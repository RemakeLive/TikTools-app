import { FRAME_GUIDE_PUBLISHER } from "./broker.js";
import { startTour } from "./tour.js";
const MAX_FRAME_GUIDES = 16;
const FRAME_GUIDE_GROUP = Symbol.for('tiktools.guides.frame-group.v1');
const localGroups = new WeakMap();
function announceGroup(broker, group) {
    // The host replaces the catalog for this webview on each announcement.
    broker.announceGuides([...group.guides.values()].map((guide) => guide.getInfo()));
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
function info(guide) {
    return {
        id: guide.id,
        title: guide.title,
        description: guide.description,
        steps: guide.steps().length,
    };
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
    const existingGroup = currentGroup();
    const group = existingGroup ?? { guides: new Map(), unsubscribe: [] };
    if (group.guides.has(guide.id))
        throw new Error(`duplicate plugin guide id \`${guide.id}\``);
    if (group.guides.size >= MAX_FRAME_GUIDES)
        throw new Error(`a plugin guide catalog supports at most ${MAX_FRAME_GUIDES} guides`);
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
        group.guides.delete(guide.id);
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
    group.guides.set(guide.id, { getInfo: () => info(guide), start });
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
        announce();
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
