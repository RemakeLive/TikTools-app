import { create, toBinary } from '@bufbuild/protobuf';
import { ProtoMessageFetchResultSchema } from '@remakelive/ttl-live-events/gen/webcast/shared/message_pb.js';
import { WebcastPushFrameSchema } from '@remakelive/ttl-live-events/gen/webcast/synthetic_proto_pb.js';
import { WebcastChatMessageSchema, WebcastGiftMessageSchema, WebcastSocialMessageSchema } from '@remakelive/ttl-live-events/gen/webcast/model/message/messages_pb.js';

const user = { id: 42n, nickname: 'Ana', displayId: 'ana', secUid: 'private' };

export function chatFrame(msgId: bigint, content: string, isHistory = false) {
  const chat = create(WebcastChatMessageSchema, { content, user });
  return push('WebcastChatMessage', toBinary(WebcastChatMessageSchema, chat), msgId, isHistory);
}

export function localFrame(sequence: number) {
  const msgId = BigInt(sequence);
  if (sequence % 3 === 1) {
    const gift = create(WebcastGiftMessageSchema, {
      user, giftId: 1n, gift: { name: 'Rose' }, repeatCount: 1, repeatEnd: 1,
    });
    return push('WebcastGiftMessage', toBinary(WebcastGiftMessageSchema, gift), msgId);
  }
  if (sequence % 3 === 2) {
    const follow = create(WebcastSocialMessageSchema, { user, action: 1n });
    return push('WebcastSocialMessage', toBinary(WebcastSocialMessageSchema, follow), msgId);
  }
  return chatFrame(msgId, 'Hello ' + sequence);
}

function push(method: string, payload: Uint8Array, msgId: bigint, isHistory = false) {
  const message = { method, payload, msgId, isHistory };
  const batch = create(ProtoMessageFetchResultSchema, { messages: [message] });
  const frame = create(WebcastPushFrameSchema, {
    payloadType: 'msg', payload: toBinary(ProtoMessageFetchResultSchema, batch),
  });
  return Buffer.from(toBinary(WebcastPushFrameSchema, frame));
}
