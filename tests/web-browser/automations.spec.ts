import { expect, test, type Locator } from '@playwright/test';
import { entry, installEngine, installStage, openTab, signIn } from './workspace.ts';

const actionName = 'Welcome viewers';
const alertName = 'Welcome alert';
const eventName = 'Greet chat';
const greeting = 'Thanks for joining';
const template = '{{ globals.greeting }} {{ event.user.nickname }}';
const speak = 'Speak aloud';
const moderate = 'Moderate chat';
const bonus = 'Award bonus points';

async function saveRecord(editor: Locator) {
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Delete…' })).toBeEnabled();
  await editor.locator('[data-guide="automation-editor-close"]').click();
}

test('hosted rules use the shared editors and persist to the account across browsers', async ({ page, browser }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: Object.assign(new EventTarget(), {
        getVoices: () => [{ lang: 'en', localService: true }],
        speak(utterance: SpeechSynthesisUtterance) {
          document.documentElement.dataset.spoken = utterance.text;
          utterance.dispatchEvent(new Event('end'));
        },
      }),
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class extends EventTarget {
        text: string;
        constructor(text: string) {
          super();
          this.text = text;
        }
        set onend(callback: EventListener) {
          this.addEventListener('end', callback);
        }
      },
    });
  });
  const email = 'hosted-rules@example.test';
  await page.goto(entry);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.locator('#login-password').fill('web-test-password');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('#live-handle')).toBeVisible();
  await openTab(page, 'Automations');
  const profile = page.locator('.profile-toolbar__trigger');
  await expect(profile).toContainText('Default');
  await expect(page.locator('[data-guide="automation-templates"]')).toHaveCount(0);
  await expect(page.locator('[data-guide="points-rules"], [data-test="automation-owner-scope"]')).toHaveCount(0);

  await test.step('save a portable variable without local secrets', async () => {
    await page.getByRole('tab', { name: 'Variables', exact: true }).click();
    await page.getByRole('button', { name: 'Add global' }).click();
    await page.getByRole('textbox', { name: 'Key', exact: true }).fill('greeting');
    await page.getByRole('combobox', { name: 'Type' }).click();
    await expect(page.getByRole('option', { name: 'Secret (local)' })).toHaveCount(0);
    await page.getByRole('option', { name: 'Text', exact: true }).click();
    await page.getByRole('textbox', { name: 'Value', exact: true }).fill(greeting);
    const save = page.getByRole('button', { name: 'Save globals' });
    await save.click();
    await expect(save).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Add global' })).toBeEnabled();
  });

  await test.step('create an account profile in the shared picker', async () => {
    await profile.click();
    await page.getByRole('button', { name: 'New profile…' }).click();
    const dialog = page.getByRole('dialog', { name: 'New profile', exact: true });
    await dialog.getByLabel('Profile name').fill('Chat show');
    await dialog.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(profile).toContainText('Chat show');
  });

  await test.step('save a log action using the variable', async () => {
    await page.getByRole('tab', { name: /^Actions/ }).click();
    await page.locator('[data-guide="automation-new-record"]').click();
    const choices = page.locator('.type-picker__card');
    await expect(choices).toHaveCount(2);
    await expect(choices.filter({ hasText: speak })).toHaveCount(0);
    await expect(choices.filter({ hasText: moderate })).toHaveCount(0);
    const picker = page.getByRole('dialog', { name: 'New action' });
    const search = picker.getByRole('searchbox');
    await search.fill('no-such-action');
    await expect(picker.getByRole('status')).toContainText('No action types match');
    await search.fill('built-in log');
    await expect(choices).toHaveCount(1);
    await expect(choices).toHaveAccessibleName('Write to the log');
    await expect(choices).toHaveAccessibleDescription(/automation log/i);
    await search.press('ArrowDown');
    await expect(choices).toBeFocused();
    await choices.press('ArrowUp');
    await expect(search).toBeFocused();
    await search.press('ArrowDown');
    await page.keyboard.press('Enter');
    const editor = page.locator('.action-editor');
    await editor.getByRole('textbox', { name: 'Name', exact: true }).fill(actionName);
    await editor.locator('[data-guide="action-editor-settings"]').getByRole('textbox').fill(template);
    await saveRecord(editor);
    await expect(page.locator('.automation-library tbody')).toContainText(actionName);
  });

  await test.step('install the providers and save their actions alongside bonus points', async () => {
    await installEngine(page, 'tts');
    await installEngine(page, 'moderation');
    await openTab(page, 'Automations');
    await page.getByRole('tab', { name: /^Actions/ }).click();
    const editor = page.locator('.action-editor');
    for (const title of [speak, moderate, bonus]) {
      await page.locator('[data-guide="automation-new-record"]').click();
      const group = title === speak ? 'Local TTS' : title === moderate ? 'Neural Moderation' : 'Built-in';
      const provider = page.locator('.type-picker__group').filter({ hasText: group });
      await provider.locator('.type-picker__card').filter({ hasText: title }).click();
      if (title === speak) {
        const field = editor.locator('[data-guide="action-editor-settings"]').getByRole('textbox');
        await field.fill(' ');
        await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
        await field.fill(template);
      }
      await saveRecord(editor);
      await expect(page.locator('.automation-library tbody')).toContainText(title);
    }
  });

  await test.step('install Stage and add its portable action to the same account', async () => {
    await installStage(page);
    await openTab(page, 'Automations');
    await page.getByRole('tab', { name: /^Actions/ }).click();
    await page.locator('[data-guide="automation-new-record"]').click();
    const choices = page.locator('.type-picker__card');
    await expect(choices).toHaveCount(5);
    await choices.filter({ hasText: /show alert/i }).click();
    const editor = page.locator('.action-editor');
    await editor.getByRole('textbox', { name: 'Name', exact: true }).fill(alertName);
    await editor.getByRole('combobox', { name: 'Alert text' }).fill(template);
    await expect(editor.getByRole('combobox', { name: 'Target document' })).toBeVisible();
    await expect(editor.getByText('Duration (ms)')).toHaveCount(0);
    await saveRecord(editor);
    await expect(page.locator('.automation-library tbody')).toContainText(alertName);
  });

  await test.step('link a supported LIVE event to the action', async () => {
    await page.getByRole('tab', { name: /^Events/ }).click();
    await page.locator('[data-guide="automation-new-record"]').click();
    const editor = page.locator('.event-editor');
    await editor.getByRole('textbox', { name: 'Name', exact: true }).fill(eventName);
    await editor.locator('[data-guide="event-editor-trigger"]').click();
    await expect(page.getByRole('option')).toHaveCount(8);
    await expect(page.getByRole('option', { name: 'Kick reward accepted', exact: true })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Someone subscribes', exact: true })).toBeVisible();
    await page.getByRole('option', { name: 'Someone comments', exact: true }).click();
    await editor.getByRole('checkbox', { name: moderate }).check();
    await expect(editor.getByRole('alert')).toContainText('For moderation');
    await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await editor.getByRole('checkbox', { name: moderate }).uncheck();
    await editor.getByRole('checkbox', { name: speak }).check();
    await editor.getByRole('checkbox', { name: bonus }).check();
    await editor.getByRole('checkbox', { name: actionName }).check();
    await editor.getByRole('checkbox', { name: alertName }).check();
  });

  await test.step('offer supported chat presets and retain conditions when the trigger changes', async () => {
    const editor = page.locator('.event-editor');
    const conditions = editor.locator('[data-guide="event-editor-conditions"]');
    await conditions.getByRole('button', { name: 'Templates…' }).click();
    const catalog = page.getByRole('dialog', { name: 'Condition templates' });
    await expect(catalog.locator('.condition-template__card')).toHaveCount(7);
    for (const name of ['Specific command', 'Any command', 'Command prefix', 'Command arguments']) {
      await expect(catalog.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(catalog.getByRole('button', { name: /subscribers|moderators/i })).toHaveCount(0);
    const preset = catalog.getByRole('button', { name: 'Message contains text', exact: true });
    await expect(preset).toHaveAccessibleDescription(/word or phrase/);
    await catalog.getByRole('searchbox').fill('phrase');
    await expect(catalog.locator('.condition-template__card')).toHaveCount(1);
    await preset.click();
    const configure = page.getByRole('dialog', { name: /Configure Message contains text/i });
    await expect(configure.getByRole('alert')).toHaveCount(0);
    await configure.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(catalog.getByRole('searchbox')).toHaveValue('phrase');
    await expect(preset).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(configure.getByRole('textbox')).toBeFocused();
    await configure.getByRole('textbox').fill('hello');
    await configure.getByRole('button', { name: 'Apply', exact: true }).click();

    const trigger = editor.locator('[data-guide="event-editor-trigger"]');
    await trigger.click();
    await page.getByRole('option', { name: 'Someone sends a gift', exact: true }).click();
    await expect(conditions.getByRole('alert')).toContainText('event.data.comment');
    await expect(editor.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await trigger.click();
    await page.getByRole('option', { name: 'Someone comments', exact: true }).click();
    await expect(conditions.getByRole('alert')).toHaveCount(0);
    await expect(conditions.getByRole('textbox', { name: 'Value', exact: true })).toHaveValue('hello');
    await saveRecord(editor);
    await expect(page.locator('.automation-library tbody')).toContainText(eventName);
  });

  await test.step('reload and verify the cloud copy without local browser data', async () => {
    await page.reload();
    await openTab(page, 'Automations');
    await expect(profile).toContainText('Chat show');
    await expect(page.locator('.automation-library tbody')).toContainText(eventName);
    const second = await browser.newPage({ baseURL: new URL(page.url()).origin, reducedMotion: 'reduce' });
    try {
      await signIn(second, email);
      await openTab(second, 'Automations');
      await expect(second.locator('.profile-toolbar__trigger')).toContainText('Chat show');
      const saved = second.locator('.automation-library tbody tr').filter({ hasText: eventName });
      await expect(saved).toContainText(actionName);
      await second.getByRole('tab', { name: 'Variables', exact: true }).click();
      await expect(second.getByRole('textbox', { name: 'Value', exact: true })).toHaveValue(greeting);
    } finally {
      await second.close();
    }
  });

  await test.step('switching profile scopes both lists without losing records', async () => {
    await profile.click();
    await page.locator('[data-profile-id="default"] .profile-panel__option-name').click();
    await expect(profile).toContainText('Default');
    await expect(page.getByText(eventName, { exact: true })).toHaveCount(0);
    await page.getByRole('tab', { name: /^Actions/ }).click();
    await expect(page.getByText(actionName, { exact: true })).toHaveCount(0);
    await profile.click();
    await page.locator('[data-profile-id="chat-show"] .profile-panel__option-name').click();
    await expect(page.locator('.automation-library tbody')).toContainText(actionName);
    await page.getByRole('tab', { name: /^Events/ }).click();
    await expect(page.locator('.automation-library tbody')).toContainText(eventName);
  });

  await test.step('enable the saved event and render a public chat message in Runs', async () => {
    const enabled = page.getByRole('switch', { name: 'Enable ' + eventName });
    await expect(enabled).not.toBeChecked();
    await enabled.click();
    await page.getByRole('button', { name: 'Confirm change' }).click();
    await expect(enabled).toBeChecked();
    const sent = page.waitForResponse(response => response.request().method() === 'POST'
      && response.url().endsWith('/stage-alerts/events'));
    await openTab(page, 'Connections');
    await page.getByRole('textbox', { name: 'Creator', exact: true }).fill('local-test');
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByRole('log')).toContainText('hello');
    await expect(page.locator('html')).toHaveAttribute('data-spoken', greeting + ' Ana');
    const response = await sent;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toEqual({ kind: 'alert', signal: 'chat', text: greeting + ' Ana' });
    await openTab(page, 'Automations');
    const run = page.locator('[data-guide="automation-runs"] tbody tr').filter({ hasText: eventName })
      .filter({ hasText: actionName }).first();
    await expect(run).toContainText(actionName);
    await expect(run.locator('.automation-runs__result')).toHaveText(greeting + ' Ana');
    await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  });
});
