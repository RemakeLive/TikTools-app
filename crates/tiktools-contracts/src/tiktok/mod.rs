//! Protobuf provenance for the TikTok automation contracts.
//!
//! Every TikTok automation-data field is normalized from one protobuf field of
//! the vendor message that carried the event. This module records that
//! projection (RemakeLive Studio field <- source path + transform) and stamps it onto
//! the generated JSON Schema as `x-native-method` / `x-native-source`, so the
//! TypeScript registry and autocomplete can show where each value comes from.
//!
//! Raw schema facts come from a snapshot of the pinned signer registry: field numbers,
//! protobuf names, JSON names, logical types, and cardinality are read
//! from [`FieldSchema`]. See `providers/tiktok/contract-export` to refresh the snapshot. This table owns only
//! what the descriptors cannot know — the normalization semantics (which
//! source path feeds which RemakeLive Studio field, and through which [`SourceTransform`]).
//! Generation fails loudly when a transform disagrees with the descriptor
//! (see `validate_projection`), so protobuf drift surfaces here instead of
//! shipping stale provenance.
//!
//! Two deliberate boundaries:
//!
//! * The runtime DTOs and their serialization are untouched: JSON output types
//!   stay authoritative from the normalized contract, and generation fails
//!   loudly if a projection's expected type drifts from what schemars emits.
//! * Transforms are declared, not inferred. The descriptor says what the
//!   source *is*; the table says what normalization *does* with it.

mod descriptor;
mod metadata;
mod method;
mod projection;
mod schema;
#[cfg(test)]
mod tests;
mod validation;

pub use descriptor::{
    FieldCardinality, FieldKind, FieldSchema, FieldValueKind, DESCRIPTOR_REVISION,
};
pub use metadata::{
    field_for_path, try_field_for_path, try_path_metadata, PathMetadata, StaleProjection,
};
pub use projection::SourceTransform;
pub use schema::replace_tiktok_contract_schemas;
