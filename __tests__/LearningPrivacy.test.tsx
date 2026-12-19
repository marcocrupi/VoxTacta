import { fireEvent, render, screen } from '@testing-library/react-native';
import { App } from '../src/app/App';
import { catalogs } from '../src/i18n';
import {
  FakeLibraryFiles,
  textFile,
} from '../src/library/testing/FakeLibraryFiles';
import { sampleDocument } from '../src/library/testing/fixtures';
import { languages, locales, type Language } from '../src/preferences';
import { FakeSpeaker } from '../src/speech/testing/FakeSpeaker';

type Stored = { status: string; text?: string };

/** The learning explanation of Settings, in reading order (PO P4.2.1). */
const explanation = (language: Language) => {
  const t = catalogs[language];
  return [t.learningPurpose, t.learningPrivacy, t.learningKeep];
};

async function openSettings(language: Language, stored: Stored) {
  const files = new FakeLibraryFiles();
  const doc = sampleDocument();
  files.files.current = textFile(
    JSON.stringify({ ...doc, settings: { ...doc.settings, language } }),
  );
  let saved = stored.text ?? '';
  const adaptive = {
    readAdaptive: async () => stored,
    writeAdaptive: jest.fn(async (text: string) => {
      saved = text;
      return { status: 'written' };
    }),
  };
  await render(
    <App files={files} speaker={new FakeSpeaker()} adaptive={adaptive} />,
  );
  const t = catalogs[language];
  // No onboarding, consent dialog or startup interruption (PO P4.2).
  expect(screen.queryByText(t.learningPurpose)).toBeNull();
  expect(screen.queryByRole('switch', { name: t.personalized })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: t.settings }));
  return { t, adaptive, saved: () => saved };
}
const toggle = (language: Language) =>
  screen.getByRole('switch', { name: catalogs[language].personalized });

/** The texts set directly in the block of the switch, in order. */
const blockTexts = (language: Language) =>
  (toggle(language).parent?.children ?? []).flatMap(child =>
    typeof child !== 'string' && child.type === 'Text'
      ? [child.props.children]
      : [],
  );

/** Asserts that the texts are all rendered, in this order. */
function expectInOrder(texts: string[]) {
  const tree = JSON.stringify(screen.toJSON());
  const at = texts.map(text => tree.indexOf(JSON.stringify(text).slice(1, -1)));
  expect(at.filter(index => index < 0)).toEqual([]);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
}

test.each(languages)(
  '%s: Settings explain learning between the switch and the reset action, in the interface language',
  async language => {
    const { t, adaptive } = await openSettings(language, { status: 'missing' });
    expect(toggle(language)).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true, disabled: false }),
    );
    for (const text of explanation(language)) {
      expect(screen.getByText(text)).toBeVisible();
      expect(screen.getByText(text)).toHaveProp(
        'accessibilityLanguage',
        locales[language],
      );
    }
    expectInOrder([t.personalized, ...explanation(language), t.resetWords]);
    // These three paragraphs, and nothing else, explain the switch.
    expect(blockTexts(language)).toEqual(explanation(language));
    expect(screen.getByRole('button', { name: t.resetWords })).toBeEnabled();
    // Opening Settings neither asks for consent nor writes anything.
    expect(adaptive.writeAdaptive).not.toHaveBeenCalled();
  },
);

test.each([
  ['an explicit P3 off', '{"version":1,"enabled":false,"models":{}}', false],
  ['a P3 on', '{"version":1,"enabled":true,"models":{}}', true],
  ['an explicit P4 off', '{"version":2,"enabled":false,"models":{}}', false],
  ['a P4 on', '{"version":2,"enabled":true,"models":{}}', true],
])(
  '%s preference is kept under the explanation without a write',
  async (_, text, checked) => {
    const { adaptive } = await openSettings('it', { status: 'text', text });
    expect(toggle('it')).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked, disabled: false }),
    );
    for (const paragraph of explanation('it')) {
      expect(screen.getByText(paragraph)).toBeVisible();
    }
    expect(adaptive.writeAdaptive).not.toHaveBeenCalled();
  },
);

test('unreadable learning data stays off and still shows the explanation', async () => {
  const { adaptive } = await openSettings('it', { status: 'unreadable' });
  expect(toggle('it')).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: false, disabled: true }),
  );
  for (const paragraph of explanation('it')) {
    expect(screen.getByText(paragraph)).toBeVisible();
  }
  expect(adaptive.writeAdaptive).not.toHaveBeenCalled();
});

test('turning learning off keeps the counts and the explanation; only a confirmed reset clears them', async () => {
  const stored = JSON.stringify({
    version: 2,
    enabled: true,
    models: {
      it: { step: 1, words: [['zefuli', 2]], pairs: [], triples: [] },
    },
  });
  const { t, saved } = await openSettings('it', {
    status: 'text',
    text: stored,
  });
  await fireEvent.press(toggle('it'));
  expect(toggle('it')).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: false }),
  );
  expect(JSON.parse(saved())).toEqual({
    ...JSON.parse(stored),
    enabled: false,
  });
  expectInOrder([t.personalized, ...explanation('it'), t.resetWords]);

  await fireEvent.press(screen.getByRole('button', { name: t.resetWords }));
  expect(screen.getByText(t.resetExplain)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: t.cancel }));
  expect(saved()).toContain('zefuli');

  await fireEvent.press(screen.getByRole('button', { name: t.resetWords }));
  await fireEvent.press(screen.getByRole('button', { name: t.resetAll }));
  expect(saved()).toBe('{"version":2,"enabled":false,"models":{}}');
  expect(screen.getByText(t.wordsCleared)).toBeVisible();
  expect(toggle('it')).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: false }),
  );
  expect(screen.getByText(t.learningKeep)).toBeVisible();
});
