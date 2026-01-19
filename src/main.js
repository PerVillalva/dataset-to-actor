import { Actor, log } from 'apify';

// A simple glue actor: read dataset items, collect their texts, call another actor once.
await Actor.init();

try {
    const input = (await Actor.getInput()) ?? {};
    const { datasetId, targetActorId, textFieldPath = 'text' } = input;

    if (!datasetId || !targetActorId) {
        throw new Error('Please provide datasetId and targetActorId.');
    }

    const dataset = await Actor.openDataset(datasetId);
    const texts = [];
    const limit = 1000;
    let offset = 0;

    const pickText = (item) => {
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        if (!item || !textFieldPath) return null;
        return textFieldPath.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), item);
    };

    while (true) {
        const { items } = await dataset.getData({ offset, limit });
        if (!items.length) break;

        await Actor.pushData(items);

        for (const item of items) {
            const textValue = pickText(item);
            if (textValue != null) texts.push(String(textValue));
        }

        offset += items.length;
    }

    if (!texts.length) {
        log.warning('No texts collected; nothing to dispatch', { datasetId });
    } else {
        const payload = { texts, sourceDatasetId: datasetId };
        const run = await Actor.call(targetActorId, payload);
        log.info('Dispatched batch', { runId: run?.id, textCount: texts.length });
    }
} catch (error) {
    log.exception(error, 'Actor run failed');
    throw error;
} finally {
    await Actor.exit();
}
