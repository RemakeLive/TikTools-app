use super::*;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Request {
    email: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Reset {
    email: String,
    code: String,
    new_password: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Change {
    current_password: String,
    new_password: String,
}

fn expired() -> ApiError {
    ApiError::new("signed_out", "Sign in again.")
}

fn policy() -> ApiError {
    ApiError::new(
        "password_policy",
        "Choose a different password with 8 to 128 characters.",
    )
}

fn invalid_code() -> ApiError {
    ApiError::new("invalid_reset_code", "Check the password reset code.")
}

fn password_error(error: Error) -> ApiError {
    match error {
        Error::Http(StatusCode::UNPROCESSABLE_ENTITY) => policy(),
        Error::Http(StatusCode::CONFLICT) => {
            ApiError::new("account_conflict", "Refresh the account before continuing.")
        }
        other => account_error(other),
    }
}

fn reset_error(error: Error) -> ApiError {
    match error {
        Error::Http(StatusCode::NOT_FOUND) => {
            ApiError::new("reset_unavailable", "Password recovery is unavailable.")
        }
        other => password_error(other),
    }
}

fn check_email(value: &str) -> Result<&str, ApiError> {
    let email = value.trim();
    if email.is_empty()
        || email.len() > 320
        || email.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err(invalid());
    }
    Ok(email)
}

pub(super) async fn has_password(slot: &mut Option<Active>) -> Result<Option<bool>, ApiError> {
    let Some(active) = slot.as_ref() else {
        return Ok(None);
    };
    match active.client.has_password().await {
        Ok(value) => Ok(Some(value)),
        Err(Error::Http(StatusCode::UNAUTHORIZED)) => {
            *slot = None;
            Err(expired())
        }
        Err(error) => Err(account_error(error)),
    }
}

impl WebAccount {
    pub(super) async fn password_options(
        &self,
        has_password: Option<bool>,
    ) -> Result<Value, ApiError> {
        let reset = self
            .backend
            .as_ref()
            .ok_or_else(unavailable)?
            .password_reset_enabled()
            .await
            .map_err(account_error)?;
        Ok(match has_password {
            Some(value) => json!({"reset": reset, "hasPassword": value}),
            None => json!({"reset": reset}),
        })
    }

    pub(super) async fn password_request(&self, input: Request) -> Result<Value, ApiError> {
        self.backend
            .as_ref()
            .ok_or_else(unavailable)?
            .request_password_reset(check_email(&input.email)?)
            .await
            .map_err(reset_error)?;
        Ok(json!({"ok": true}))
    }

    pub(super) async fn password_reset(&self, input: Reset) -> Result<Value, ApiError> {
        if input.code.len() != 32
            || !input
                .code
                .bytes()
                .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
        {
            return Err(invalid_code());
        }
        if !(8..=128).contains(&input.new_password.chars().count()) {
            return Err(policy());
        }
        self.backend
            .as_ref()
            .ok_or_else(unavailable)?
            .confirm_password_reset(check_email(&input.email)?, &input.code, &input.new_password)
            .await
            .map_err(|error| match error {
                Error::Http(StatusCode::BAD_REQUEST) => invalid_code(),
                other => reset_error(other),
            })?;
        Ok(json!({"ok": true}))
    }
}

pub(super) async fn change(slot: &mut Option<Active>, input: Change) -> Result<Value, ApiError> {
    let active = slot.as_ref().ok_or_else(expired)?;
    if input.current_password.is_empty() || input.current_password.chars().count() > 128 {
        return Err(invalid());
    }
    if input.current_password == input.new_password
        || !(8..=128).contains(&input.new_password.chars().count())
    {
        return Err(policy());
    }
    match active
        .client
        .change_password(&input.current_password, &input.new_password)
        .await
    {
        Ok(()) => {
            *slot = None;
            Ok(json!({"ok": true}))
        }
        Err(Error::Http(StatusCode::UNAUTHORIZED)) => {
            *slot = None;
            Err(expired())
        }
        Err(Error::Http(StatusCode::FORBIDDEN)) => Err(ApiError::new(
            "invalid_credentials",
            "Check your current password.",
        )),
        Err(error) => Err(password_error(error)),
    }
}
