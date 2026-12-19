<img align="right" src="docs/images/voxtacta.png" width="88" height="88" alt="">

# VoxTacta

<p>
  <a href="README.it.md" title="Italiano" aria-label="Italiano">🇮🇹</a> &nbsp;
  <a href="README.md" title="English" aria-label="English">🇺🇸</a> &nbsp;
  <a href="README.es.md" title="Español" aria-label="Español">🇪🇸</a> &nbsp;
  <a href="README.fr.md" title="Français" aria-label="Français">🇫🇷</a> &nbsp;
  <a href="README.de.md" title="Deutsch" aria-label="Deutsch">🇩🇪</a>
</p>

When speaking is difficult, you can use your tablet’s voice. Tap a card to
say “I am thirsty” or type a message and have your tablet read it aloud.

VoxTacta is a free, open-source app for augmentative and alternative
communication (AAC). It works offline, with no accounts, ads or paid features.

<p>
  <img src="docs/images/en-grid.png" width="49%" alt="Six cards in the starter grid, including Yes, No and I am thirsty">
  <img src="docs/images/en-keyboard.png" width="49%" alt="Alphabetical keyboard with HELLO ready to read aloud and letter sounds turned off">
</p>

## What you can do

- **Make your own cards.** Save letters, words or phrases you use often.
  Add a photo to make a card easier to recognize.
- **Arrange your grids.** Choose fewer rows and columns for larger cards.
  Cards stay in place when you turn your tablet.
- **Type with large keys.** Choose alphabetical order or QWERTY. Hear
  each letter as you type or just the full message when you’re ready.
- **Choose a language and voice.** Select English, Italian, Spanish, French
  or German and preview the voices available on your tablet for that language.

## How to try VoxTacta

**iPadOS 15.1+ · Android tablets with Android 7.0+**

VoxTacta is in development. There’s no public release yet. To speak
offline, your tablet needs an installed voice for the selected language
and region.

Build from source for an [Android tablet](docs/DEVELOPMENT.md#android-tablet)
or try the [iPad simulator on a Mac](docs/DEVELOPMENT.md).

## Say your first message

Open **My grids** and choose the starter grid. In English, it’s called
**Everyday communication**. Tap **I am thirsty** to hear your tablet say
the phrase.

## Privacy and data

VoxTacta saves your grids, settings and copies of the photos you choose on
your tablet. It sends no analytics and does not sync data to the cloud.
Your iPad backup may include this data. On Android, uninstalling the app
can erase your grids and their local backup.

**Personalized suggestions** is on by default. While it is on, the
keyboard learns only when you tap **Read aloud**. It then counts words,
word pairs and three-word sequences on your tablet alone. These counts and
the switch stay out of backups. The counts are not a list of your
messages, but they could be enough to reconstruct longer messages, or parts
of them, word for word. Turning the switch off in Settings stops learning
and keeps the counts. **Clear learned words** removes them in all
languages.

In **Settings → Backup and restore**, use **Create backup** to save one
`.voxtacta` file on your device, an external drive or a service offered by
the file picker. **The file is unencrypted and may contain private text and
photos.** Keep it somewhere safe. **Restore backup** lets you compare the
contents before replacing all grids, cards, images and settings on either
an iPad or an Android tablet.

## User guide

The [VoxTacta user guide](docs/USER_GUIDE.md) shows you how to
[type a message](docs/USER_GUIDE.md#type-a-message),
[create a grid](docs/USER_GUIDE.md#create-a-grid) and
[choose a voice](docs/USER_GUIDE.md#choose-a-language-and-voice).

## Help and contributions

You can [report a problem or suggest an improvement on GitHub](https://github.com/marcocrupi/VoxTacta/issues).
If something goes wrong, include your tablet model, OS version and what
happened. Use made-up examples and leave out personal messages and photos.

To contribute code, see the [developer guide](docs/DEVELOPMENT.md).

## Author and license

VoxTacta was created and is maintained by [@marcocrupi](https://github.com/marcocrupi).

[Apache License 2.0](LICENSE) · [Third-party notices](NOTICE)
