import { createActionId, createEventId } from '@automation/behavior/schema.ts';
import type { LibraryMutation } from '@/entities/rule-template/model/library-contracts.ts';
import { parseRuleProfile, resolvedPacks, type ProfilePack } from '@/entities/rule-template/lib/rule-profiles.ts';
import { buildProfileDoc } from '@/entities/rule-template/lib/profile-document.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { supportedAction, supportedEvent, type HostedRules } from './hosted-rules.ts';

export type ProfileChange = Extract<LibraryMutation, {
  operation: 'create-profile' | 'switch-profile' | 'delete-profile' | 'rename-profile' | 'import-profile';
}> | { operation: 'duplicate-profile'; id: string; name: string };

export function allPacks(data: HostedRules) {
  return resolvedPacks(data.profiles.packs, data.events.map(e => e.id), data.actions.map(a => a.id));
}

/** A portable template represents an event with its linked actions. Refuse
 * partial files or templates that the shared importer would reject. */
export function exportableProfile(data: HostedRules, pack: ProfilePack, defaultName: string) {
  const result = buildProfileDoc(pack, data.events, data.actions);
  if (!result.entries || result.skipped) return;
  const linked = new Set(data.events.filter(e => pack.eventIds.includes(e.id)).flatMap(e => e.actionIds));
  if (!pack.actionIds.every(id => linked.has(id))) return;
  if (pack.id === 'default') {
    result.doc.id = 'default-copy';
    result.doc.name = defaultName;
  }
  if (parseRuleProfile(result.doc).ok) return JSON.stringify(result.doc, null, 2);
}

// All ownership changes, including removal of the contained records, must share
// the account document's compare-and-swap with the definitions themselves.
export function changeProfiles(data: HostedRules, change: ProfileChange) {
  const catalog = data.profiles;
  const packs = allPacks(data);
  function reject(): never { throw new ControlCallError('invalid_params', 'Unsupported profile.'); }
  function add(descriptor: Pick<ProfilePack, 'id' | 'name' | 'description'>) {
    if (catalog.packs.length >= 32) throw new ControlCallError('too_large', 'Profile limit reached.');
    let id = descriptor.id;
    for (let index = 2; packs.some(pack => pack.id === id); index++) {
      const suffix = '-' + index;
      id = Array.from(descriptor.id).slice(0, 64 - suffix.length).join('') + suffix;
    }
    const pack: ProfilePack = { id, name: descriptor.name, description: descriptor.description, actionIds: [], eventIds: [] };
    catalog.packs.push(pack);
    return pack;
  }
  if (change.operation === 'create-profile') {
    catalog.activeId = add(change).id;
    return;
  }
  if (change.operation === 'import-profile') {
    const pack = add(change.profile);
    if (!change.entries.length) reject();
    for (const { actions, event } of change.entries) {
      if (!actions.every(supportedAction) || !supportedEvent(event) ||
          actions.some(a => a.typeId !== 'core.log' && !data.stage)) reject();
      // Imported rules require explicit activation after review.
      data.actions.push(...actions);
      data.events.push({ ...event, enabled: false });
      pack.actionIds.push(...actions.map(a => a.id));
      pack.eventIds.push(event.id);
    }
    catalog.activeId = pack.id;
    return;
  }
  const pack = packs.find(item => item.id === change.id);
  if (!pack) return reject();
  if (change.operation === 'switch-profile') {
    catalog.activeId = pack.id;
    return;
  }
  if (change.operation === 'duplicate-profile') {
    const copy = add({ id: crypto.randomUUID(), name: change.name, description: pack.description });
    const ids = new Map<string, string>();
    for (const action of data.actions.filter(a => pack.actionIds.includes(a.id))) {
      const id = createActionId();
      ids.set(action.id, id);
      data.actions.push({ ...action, id });
      copy.actionIds.push(id);
    }
    for (const event of data.events.filter(e => pack.eventIds.includes(e.id))) {
      const id = createEventId();
      data.events.push({ ...event, id, enabled: false, actionIds: event.actionIds.map(old => ids.get(old) ?? reject()) });
      copy.eventIds.push(id);
    }
    catalog.activeId = copy.id;
    return;
  }
  if (pack.id === 'default') reject();
  if (change.operation === 'rename-profile') {
    pack.name = change.name;
    return;
  }
  if (change.operation !== 'delete-profile') reject();
  data.events = data.events.filter(e => !pack.eventIds.includes(e.id));
  data.actions = data.actions.filter(a => !pack.actionIds.includes(a.id));
  catalog.packs = catalog.packs.filter(p => p.id !== pack.id);
  if (catalog.activeId === pack.id) catalog.activeId = 'default';
}
