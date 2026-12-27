import { create, toBinary } from '@bufbuild/protobuf';
import { ProtoMessageFetchResultSchema } from '@remakelive/ttl-live-events/gen/webcast/shared/message_pb.js';
import { WebcastPushFrameSchema } from '@remakelive/ttl-live-events/gen/webcast/synthetic_proto_pb.js';
import { WebcastChatMessageSchema } from '@remakelive/ttl-live-events/gen/webcast/model/message/messages_pb.js';

export function chatFrame(msgId: bigint, content: string, isHistory = false) {
  const chat = create(WebcastChatMessageSchema, {
    content, user: { id: 42n, nickname: 'Ana', displayId: 'ana', secUid: 'private' },
  });
  const message = {
    method: 'WebcastChatMessage', payload: toBinary(WebcastChatMessageSchema, chat), msgId, isHistory,
  };
  const batch = create(ProtoMessageFetchResultSchema, { messages: [message] });
  const frame = create(WebcastPushFrameSchema, {
    payloadType: 'msg', payload: toBinary(ProtoMessageFetchResultSchema, batch),
  });
  return Buffer.from(toBinary(WebcastPushFrameSchema, frame));
}
