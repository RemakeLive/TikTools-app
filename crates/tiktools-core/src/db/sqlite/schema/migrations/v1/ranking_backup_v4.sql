UPDATE aggregation_definitions SET definition_json = replace(definition_json,'live.gift','tiktok.gift');
UPDATE aggregation_session_checkpoints SET checkpoint_json = replace(checkpoint_json,'live.gift','tiktok.gift');
PRAGMA application_id=4;
