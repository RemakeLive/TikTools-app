//! Password recovery never carries a session. A password change requires one.
use super::{Backend, Client, Error, StatusCode};
use serde::Deserialize;
use serde_json::json;

impl Backend {
    fn account_transport(&self) -> Result<Client, Error> {
        if !self.requires_login() {
            return Err(Error::Configuration);
        }
        Client::transport(self.origin())
    }

    pub async fn password_reset_enabled(&self) -> Result<bool, Error> {
        #[derive(Deserialize)]
        struct Providers {
            #[serde(default)]
            password_reset: bool,
        }
        let client = self.account_transport()?;
        let providers: Providers = client
            .json(client.http.get(format!("{}/auth/providers", client.origin)))
            .await?;
        Ok(providers.password_reset)
    }

    /// Acceptance does not reveal whether the email belongs to an account.
    pub async fn request_password_reset(&self, email: &str) -> Result<(), Error> {
        let client = self.account_transport()?;
        let request = client
            .http
            .post(format!("{}/password/reset/request", client.origin))
            .json(&json!({ "email": email }));
        client.send(request, StatusCode::ACCEPTED).await?;
        Ok(())
    }

    pub async fn confirm_password_reset(
        &self,
        email: &str,
        code: &str,
        new_password: &str,
    ) -> Result<(), Error> {
        let client = self.account_transport()?;
        let request = client
            .http
            .post(format!("{}/password/reset/confirm", client.origin))
            .json(&json!({ "email": email, "code": code, "new_password": new_password }));
        client.send(request, StatusCode::NO_CONTENT).await?;
        Ok(())
    }
}

impl Client {
    pub async fn has_password(&self) -> Result<bool, Error> {
        #[derive(Deserialize)]
        struct Plan {
            owner: String,
            has_password: bool,
        }
        let owner = self.owner.as_ref().ok_or(Error::Configuration)?;
        let plan: Plan = self
            .json(self.http.get(format!("{}/plan", self.origin)))
            .await?;
        if &plan.owner != owner {
            return Err(Error::Protocol);
        }
        Ok(plan.has_password)
    }

    /// Success revokes all sessions. The caller must discard this client.
    pub async fn change_password(&self, current: &str, new_password: &str) -> Result<(), Error> {
        if self.owner.is_none() {
            return Err(Error::Configuration);
        }
        let request = self
            .http
            .post(format!("{}/account/password", self.origin))
            .json(&json!({ "current_password": current, "new_password": new_password }));
        self.send(request, StatusCode::NO_CONTENT).await?;
        Ok(())
    }
}
