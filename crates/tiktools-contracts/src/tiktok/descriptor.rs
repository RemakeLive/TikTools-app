//! Local descriptor types for the automation schema's protobuf provenance.
//!
//! The generated snapshot carries names and types. This module has no
//! transport or decoding responsibilities.

#[rustfmt::skip]
#[path = "descriptor_snapshot.rs"]
mod snapshot;

/// Wire representation recorded for a protobuf field.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FieldKind {
    Varint,
    Fixed64,
    Fixed32,
    String,
    Bytes,
    /// Fully qualified name of the nested message.
    Message(&'static str),
}

/// Logical type declared by a protobuf field.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FieldValueKind {
    Double,
    Float,
    Int64,
    Uint64,
    Int32,
    Fixed64,
    Fixed32,
    Bool,
    String,
    Message(&'static str),
    Bytes,
    Uint32,
    Enum(&'static str),
    Sfixed32,
    Sfixed64,
    Sint32,
    Sint64,
}

/// The descriptor label governing how many values the field can hold.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FieldCardinality {
    Optional,
    Required,
    Repeated,
}

/// A field in the checked-in TikTok descriptor snapshot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FieldSchema {
    pub number: u32,
    pub name: &'static str,
    pub json_name: &'static str,
    pub kind: FieldKind,
    pub value_kind: FieldValueKind,
    pub cardinality: FieldCardinality,
    pub is_map: bool,
    pub oneof_name: Option<&'static str>,
    pub oneof_index: Option<i32>,
    pub deprecated: bool,
}

/// Signer commit from which the automation descriptors were exported.
pub const DESCRIPTOR_REVISION: &str = snapshot::REVISION;

const fn field(
    number: u32,
    name: &'static str,
    json_name: &'static str,
    value_kind: FieldValueKind,
    cardinality: FieldCardinality,
) -> FieldSchema {
    let kind = match value_kind {
        FieldValueKind::Double | FieldValueKind::Fixed64 | FieldValueKind::Sfixed64 => {
            FieldKind::Fixed64
        }
        FieldValueKind::Float | FieldValueKind::Fixed32 | FieldValueKind::Sfixed32 => {
            FieldKind::Fixed32
        }
        FieldValueKind::String => FieldKind::String,
        FieldValueKind::Bytes => FieldKind::Bytes,
        FieldValueKind::Message(name) => FieldKind::Message(name),
        _ => FieldKind::Varint,
    };
    FieldSchema {
        number,
        name,
        json_name,
        kind,
        value_kind,
        cardinality,
        is_map: false,
        oneof_name: None,
        oneof_index: None,
        deprecated: false,
    }
}

pub(super) struct MessageSchema {
    pub(super) name: &'static str,
    pub(super) fields: &'static [FieldSchema],
}

pub(super) fn schema_by_name(name: &str) -> Option<&'static MessageSchema> {
    let index = snapshot::MESSAGES
        .binary_search_by(|schema| schema.name.cmp(name))
        .ok()?;
    Some(&snapshot::MESSAGES[index])
}

pub(super) fn schema_for_method(method: &str) -> Option<&'static MessageSchema> {
    let index = snapshot::METHODS
        .binary_search_by(|(known, _)| known.cmp(&method))
        .ok()?;
    schema_by_name(snapshot::METHODS[index].1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snapshot_indexes_resolve_each_exported_descriptor_and_method() {
        for schema in snapshot::MESSAGES {
            assert!(std::ptr::eq(schema_by_name(schema.name).unwrap(), schema));
        }
        for &(method, name) in snapshot::METHODS {
            assert_eq!(
                schema_for_method(method).map(|schema| schema.name),
                Some(name)
            );
        }
    }
}
