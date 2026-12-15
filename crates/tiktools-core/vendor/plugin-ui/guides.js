import { FRAME_GUIDE_PUBLISHER } from "./broker.js";
import { startTour } from "./tour.js";
const MAX_FRAME_GUIDES = 16;
const MAX_GUIDE_TITLE = 120;
const MAX_GUIDE_DESCRIPTION = 400;
const MAX_GUIDE_STEPS = 32;
const GUIDE_ID = /^[a-z0-9-]{1,64}$/u;
const FRAME_GUIDE_GROUP = Symbol.for('tiktools.guides.frame-group.v1');
const localGroups = new WeakMap();
function announceGroup(broker, group, initial) {
    // Nested membership changes can publish with the last known good metadata
    // without calling the user callback that caused the change a second time.
    if (group.collecting) {
        broker.announceGuides([...group.guides.values()].map((guide) => guide.metadata));
        return;
    }
    const revision = group.revision;
    const refreshed = [];
    const errors = [];
    group.collecting = true;
    try {
        for (const guide of [...group.guides.values()]) {
            let metadata = guide.metadata;
            if (guide !== initial) {
                try {
                    metadata = guide.getInfo();
                }
                catch (error) {
                    // Publishing valid siblings (or an empty withdrawal) must not
                    // depend on every localized title and steps callback succeeding.
                    errors.push({ id: metadata.id, error });
                }
            }
            if (group.revision !== revision) {
                // A nested update has already published current membership. Refresh
                // its localization once after this callback unwinds.
                if (!group.refreshQueued && group.guides.size > 0) {
                    group.refreshQueued = true;
                    queueMicrotask(() => {
                        try {
                            if (group.guides.size > 0)
                                announceGroup(broker, group);
                        }
                        finally {
                            group.refreshQueued = false;
                        }
                    });
                }
                return;
            }
            refreshed.push({ guide, metadata });
        }
    }
    finally {
        group.collecting = false;
    }
    for (const { guide, metadata } of refreshed)
        guide.metadata = metadata;
    broker.announceGuides(refreshed.map(({ metadata }) => metadata));
    for (const { id, error } of errors)
        console.warn(`Could not refresh plugin guide ${id}`, error);
}
function cleanUp(actions) {
    const failures = [];
    for (const action of actions) {
        try {
            action();
        }
        catch (error) {
            failures.push(error);
        }
    }
    // Continue tearing down even if a host unsubscribe or UI callback throws.
    if (failures.length === 1)
        throw failures[0];
    if (failures.length > 1)
        throw new AggregateError(failures, 'Plugin guide cleanup failed');
}
function info(id, guide) {
    const { title, description } = guide;
    if (typeof title !== 'string' || title.trim().length === 0 || title.length > MAX_GUIDE_TITLE
        || typeof description !== 'string' || description.length > MAX_GUIDE_DESCRIPTION) {
        throw new Error(`invalid catalog metadata for plugin guide \`${id}\``);
    }
    const steps = guide.steps();
    if (!Array.isArray(steps))
        throw new Error(`plugin guide \`${id}\` must return an array of steps`);
    return { id, title, description, steps: Math.min(steps.length, MAX_GUIDE_STEPS) };
}
/** Registers a sandboxed plugin tour with the host catalog and starts it when
 * the host asks. Re-announcement on locale changes is owned here so plugins do
 * not duplicate guide lifecycle glue. */
export function registerPluginGuide(broker, guide) {
    let tour = null;
    let disposed = false;
    let generation = 0;
    let forgetCleanup;
    // Custom adapters retain broker-scoped ownership. The real iframe client
    // shares a publisher (and its guide group) across both hosted module URLs.
    const framePublisher = broker[FRAME_GUIDE_PUBLISHER]?.();
    const publisher = framePublisher ?? broker;
    const currentGroup = () => framePublisher ? framePublisher[FRAME_GUIDE_GROUP] : localGroups.get(broker);
    const id = guide.id;
    if (typeof id !== 'string' || !GUIDE_ID.test(id))
        throw new Error('invalid plugin guide id');
    const validateSpace = (group) => {
        if (!group)
            return;
        if (group.guides.has(id))
            throw new Error(`duplicate plugin guide id \`${id}\``);
        if (group.guides.size >= MAX_FRAME_GUIDES)
            throw new Error(`a plugin guide catalog supports at most ${MAX_FRAME_GUIDES} guides`);
    };
    validateSpace(currentGroup());
    // Validate before mutating the group. steps() may synchronously change the
    // active group, so check membership and capacity again after calling it.
    const initialMetadata = info(id, guide);
    const existingGroup = currentGroup();
    validateSpace(existingGroup);
    const group = existingGroup ?? { guides: new Map(), unsubscribe: [], revision: 0, collecting: false, refreshQueued: false };
    function stop() {
        generation += 1;
        const previousTour = tour;
        tour = null;
        previousTour?.stop();
    }
    function start() {
        if (disposed)
            return;
        const nextGeneration = generation + 1;
        stop();
        if (generation !== nextGeneration)
            return;
        guide.beforeStart?.();
        if (generation !== nextGeneration)
            return;
        const steps = guide.steps();
        if (generation !== nextGeneration)
            return;
        const nextTour = startTour(steps, guide.labels, guide.options ?? {});
        if (generation !== nextGeneration) {
            nextTour.stop();
            return;
        }
        tour = nextTour;
        void nextTour.finished.then(() => {
            if (tour === nextTour)
                tour = null;
        });
    }
    function announce() {
        if (!disposed)
            announceGroup(publisher, group);
    }
    function dispose() {
        if (disposed)
            return;
        disposed = true;
        forgetCleanup?.();
        group.guides.delete(id);
        group.revision += 1;
        const remaining = group.guides.size > 0;
        if (!remaining) {
            if (framePublisher)
                delete framePublisher[FRAME_GUIDE_GROUP];
            else
                localGroups.delete(broker);
        }
        const actions = [() => announceGroup(publisher, group)];
        if (!remaining)
            actions.push(...group.unsubscribe.splice(0));
        actions.push(stop);
        cleanUp(actions);
    }
    const entry = { getInfo: () => info(id, guide), metadata: initialMetadata, start };
    group.guides.set(id, entry);
    group.revision += 1;
    if (!existingGroup) {
        if (framePublisher)
            framePublisher[FRAME_GUIDE_GROUP] = group;
        else
            localGroups.set(broker, group);
    }
    try {
        if (!existingGroup) {
            group.unsubscribe.push(publisher.onTourStart((tourId) => group.guides.get(tourId)?.start()));
            group.unsubscribe.push(publisher.watchLocale(() => {
                if (currentGroup() === group)
                    announceGroup(publisher, group);
            }));
        }
        if (!disposed)
            announceGroup(publisher, group, entry);
        forgetCleanup = broker.trackGuideCleanup?.(dispose);
    }
    catch (error) {
        // Registering is atomic for local state and listeners even if a provided
        // broker rejects its initial subscription or announcement.
        try {
            dispose();
        }
        catch (cleanupError) {
            throw new AggregateError([error, cleanupError], 'Plugin guide registration failed');
        }
        throw error;
    }
    return {
        start,
        stop,
        active: () => tour?.active() ?? false,
        announce,
        dispose,
    };
}
