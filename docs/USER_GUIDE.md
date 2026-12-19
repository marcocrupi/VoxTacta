# VoxTacta user guide

[Back to the overview](../README.md) · [Leggi in italiano](USER_GUIDE.it.md)

From the start screen, choose **My grids** to use cards, **Keyboard** to
type a message or **Settings** to change the language and voice.

On Android, use **Back** to close the system keyboard or cancel an open
form. Save first to keep edits. Back also leaves Move, editing or the current
screen one step at a time.

## Speak with cards

1. Tap **My grids**. The first time you open VoxTacta, you’ll find a grid
   with six cards in the app’s initial language.
2. If the app started in English, open **Everyday communication** and tap
   **I am thirsty**. Your tablet reads the words on the card aloud.
3. To repeat the phrase, wait for the voice to finish and tap the card
   again. Tapping a different card interrupts the current phrase and
   reads the new one.

Tap **My grids** to go back to the list. From there, choose another grid
or tap **Start** to return to the start screen.

## Type a message

Tap **Keyboard**. By default, your tablet says each letter or digit as you type.
To type silently, tap the speaker button before you start. You can still
use **Read aloud**.

Try typing **HELLO** and tap **Read aloud** to hear the full message.

- The keyboard starts in alphabetical order. Under **Settings → Keyboard layout**,
  choose **Alphabetical** or **QWERTY**. Your message stays in place. The
  tablet remembers your choice even if you switch languages.
- In Italian, tap **À È +** for accented vowels. In alphabetical order,
  J, K, W, X and Y are there too. QWERTY puts them on the main keyboard.
  Choose a letter to return or tap **ABC** to go back without typing.
- Tap **123** to type one or more digits. Tap **ABC** to return to letters.
- Use **Space** between words and **Delete** to remove the last character.
- Tap a suggested word to finish the current word or add the next one.
  The keyboard adds a space. Tap **Delete** straight away to undo that choice.
  You can also keep typing and ignore the suggestions.
- With letter sounds on, the tablet says the word you choose. Suggestions
  work offline and can use words from your cards.

Tap **Start** to stop speech and return to the start screen. Your text
will still be there when you return to the keyboard. It won’t be saved
when the app restarts.

### Let the keyboard learn

The keyboard learns from your messages. **Personalized suggestions** is on
when you start using VoxTacta; you can turn it off in **Settings**. Start
with an empty message. When you tap **Read aloud**, the tablet counts
words, word pairs and three-word sequences in the selected language.
Playing the same message again does not increase the counts. A new name
needs at least two separate messages. After two messages with the same
three words, the first two words suggest the third.

Anyone using this tablet may see those words and phrases. The counts are
not a list of your messages, but they can be enough to rebuild messages
word for word, even long ones. Turn the switch off to stop learning and
hide personal suggestions. The counts stay on the tablet. To remove them,
tap **Clear learned words** and confirm **Clear in all languages**. The
switch keeps its current setting. Backups and restores leave the switch
and learned words out.

## Create a grid

1. Open **My grids** and tap **New grid**.
2. Give the grid a name, such as “At the table”.
3. Choose 1 to 6 rows and 1 to 6 columns. For larger cards, choose fewer
   rows and columns. **You can’t resize a grid after you create it.**
4. Tap **Create**. The new grid opens in editing mode, ready for you to
   add cards.

Cards stay in the same positions when you turn your tablet.

## Add or edit a card

If you already have a grid, open it and tap **Edit**. Cards stay silent
while you edit.

1. Tap an empty cell to add a card or tap an existing card to change it.
2. Enter what you want to say, such as “I need a break”. Your tablet will
   read the exact words you put on the card.
3. If a photo helps you recognize the card, tap **Add image** and choose
   one from Photos on iPad or the system picker on Android.
   If the card already has a picture, you can choose
   **Replace image** or **Remove image**.
4. Tap **Add** for a new card or **Save** for an existing one. To leave
   the card unchanged, tap **Cancel**.
5. Tap **Done** to speak with that grid again.

## Move a card

While editing, tap a saved card, choose **Move** and tap its destination
in the same grid. To leave it in place, tap **Cancel** before choosing a
destination.

You can also press and hold a card, then drag it. You’ll see how the grid
will change before you let go.

- **Empty cell** — Only the card you chose moves.
- **Occupied cell** — Your card takes that spot. The card that was there
  and any cards and gaps in between shift one place toward the starting point.

## Choose a language and voice

The first time you open VoxTacta, it uses your tablet’s main language if
supported. Otherwise, it starts in Italian. In **Settings**, choose English,
Italian, Spanish, French or German. This changes the controls, keyboard and
speech. Existing cards keep their original text.

1. Tap **Listen** to try a voice without changing your selection. Tap
   **Stop** to end the sample.
2. Tap a voice name to select it or choose **Automatic** to let VoxTacta
   pick a voice.

If your voice becomes unavailable, VoxTacta keeps your choice and tells
you when it uses another voice for the same language and region. If no
suitable voice is available, check Accessibility settings on iPad or the
text-to-speech settings on Android. The Android list includes only voices
the speech engine reports as installed and usable offline for the selected
region. Some devices show technical names. Use **Listen** to compare them.

## Data and backups

VoxTacta saves grids, settings and copies of card images on your tablet.
The system picker may need a connection to fetch a picture when you choose it. Once
you save the card, you can use it offline.

VoxTacta doesn’t sync data to the cloud. Regular iPad backups may include
app data. On Android, keep the app installed to retain your local library.
Deleting the app or clearing its storage can erase your grids and recovery copy.

### Create a backup

1. Open **Settings → Backup and restore**. Check the number of grids, cards
   and images. The last export date is unavailable until your first export.
2. Tap **Create backup**. Choose a safe location for the `.voxtacta` file.
   **Anyone who can open the file can read its contents. It is unencrypted
   and may contain private text and photos.** The file includes saved
   settings and card images. It leaves out the keyboard layout, current message,
   learned words and personalization switch.
3. Save locally to work offline. The system picker may also offer an
   external drive or a service such as Google Drive. Manage sign-in and
   check uploads with that service. The export date records a successful
   save through the picker. It cannot confirm cloud sync.

### Restore on this or another tablet

You can move a backup between iPad and Android tablets in either direction.
First create a separate backup of anything you want to keep on the receiving
tablet. **Restoring replaces the whole library, including settings.**
The keyboard layout stays as you chose it on this tablet.

1. In **Settings**, tap **Restore backup** and choose a trusted
   `.voxtacta` file. Leave the file zipped.
2. Compare the creation date and both sets of counts. Tap **Cancel** to
   leave your library unchanged or **Replace everything** to continue.
3. Check **My grids**. The language can change. If the saved voice is
   unavailable, VoxTacta keeps the preference and looks for an offline
   voice for the same language and region.

If a file is rejected, check free space, image availability and whether
both tablets have compatible app versions. If a change is unconfirmed,
use **Try again** to check it before doing anything else.

### Local recovery

If the grid file is missing or damaged, you may see **Restore backup**.
Confirming restores a local copy of your grids and settings. **The copy
may be missing recent changes.**
