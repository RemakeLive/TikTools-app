import { startTour } from "./tour.js";
const groups = new WeakMap();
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
    const existingGroup = groups.get(broker);
    const group = existingGroup ?? { guides: new Map(), unsubscribe: [] };
    if (group.guides.has(guide.id))
        throw new Error(`duplicate plugin guide id \`${guide.id}\``);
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
            announceGroup(broker, group);
    }
    function dispose() {
        if (disposed)
            return;
        disposed = true;
        group.guides.delete(guide.id);
        const remaining = group.guides.size > 0;
        if (!remaining)
            groups.delete(broker);
        // The broker requires a tour subscription to send an announcement, even
        // for an empty catalog. Announce before unsubscribing the last guide.
        const actions = [() => announceGroup(broker, group)];
        if (!remaining)
            actions.push(...group.unsubscribe.splice(0));
        actions.push(stop);
        cleanUp(actions);
    }
    group.guides.set(guide.id, { getInfo: () => info(guide), start });
    if (!existingGroup)
        groups.set(broker, group);
    try {
        if (!existingGroup) {
            group.unsubscribe.push(broker.onTourStart((tourId) => group.guides.get(tourId)?.start()));
            group.unsubscribe.push(broker.watchLocale(() => {
                if (groups.get(broker) === group)
                    announceGroup(broker, group);
            }));
        }
        announce();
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
