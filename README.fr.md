<img align="right" src="docs/images/voxtacta.png" width="88" height="88" alt="">

# VoxTacta

<p>
  <a href="README.it.md" title="Italiano" aria-label="Italiano">🇮🇹</a> &nbsp;
  <a href="README.md" title="English" aria-label="English">🇺🇸</a> &nbsp;
  <a href="README.es.md" title="Español" aria-label="Español">🇪🇸</a> &nbsp;
  <a href="README.fr.md" title="Français" aria-label="Français">🇫🇷</a> &nbsp;
  <a href="README.de.md" title="Deutsch" aria-label="Deutsch">🇩🇪</a>
</p>

Quand vous avez du mal à parler, vous pouvez utiliser la voix de votre tablette.
Touchez une carte pour dire « J’ai soif » ou écrivez un message pour que
la tablette le lise à voix haute.

VoxTacta est une application gratuite et open source de communication
alternative et améliorée (CAA). Elle fonctionne hors ligne, sans compte,
sans publicité et sans fonctionnalités payantes.

<p>
  <img src="docs/images/fr-grid.png" width="49%" alt="Les six cartes de la grille de départ, dont Oui, Non et J’ai soif">
  <img src="docs/images/fr-keyboard.png" width="49%" alt="Clavier alphabétique avec le message BONJOUR prêt à être lu à voix haute et la lecture des lettres désactivée">
</p>

## Ce que vous pouvez faire

- **Créez vos propres cartes.** Enregistrez les lettres, les mots et les
  phrases que vous utilisez souvent. Ajoutez une photo pour reconnaître une carte.
- **Organisez vos grilles.** Choisissez moins de lignes et de colonnes pour
  agrandir les cartes. Elles restent à leur place quand vous tournez la tablette.
- **Écrivez avec de grandes touches.** Choisissez le clavier
  alphabétique ou QWERTY. Vous pouvez écouter chaque lettre en écrivant ou seulement
  le message complet à la fin.
- **Choisissez la langue et la voix.** Sélectionnez le français, l’italien,
  l’anglais, l’espagnol ou l’allemand, puis écoutez les voix disponibles
  sur votre tablette pour cette langue.

## Comment essayer VoxTacta

**iPadOS 15.1 ou version ultérieure · Tablettes sous Android 7.0 ou version ultérieure**

VoxTacta est en cours de développement. Il n’existe pas encore de version
publique. Pour parler hors ligne, votre tablette doit disposer d’une voix
installée pour la langue et la région choisies.

Le guide technique en anglais explique comment essayer VoxTacta à partir
du code source sur [tablette Android](docs/DEVELOPMENT.md#android-tablet)
ou dans le [simulateur d’iPad sur Mac](docs/DEVELOPMENT.md).

## Votre premier message

Ouvrez **Mes grilles** et choisissez la grille de départ. En français, elle
s’appelle **Communication quotidienne**. Touchez **J’ai soif** pour que
la tablette prononce la phrase.

## Confidentialité et données

VoxTacta enregistre sur votre tablette vos grilles, vos réglages et une copie
des photos que vous choisissez. L’application n’envoie aucune statistique
d’utilisation et ne synchronise pas vos données dans le cloud. La sauvegarde
de l’iPad peut inclure ces données. Sur Android, la désinstallation peut
effacer vos grilles et leur copie locale.

Les **Suggestions personnalisées** sont activées par défaut. Lorsqu’elles
sont activées, le clavier n’apprend que lorsque vous touchez **Lire**. Il
compte alors les mots, les paires et les suites de trois mots sur la
tablette uniquement. Ces compteurs et ce réglage sont exclus des
sauvegardes. Les compteurs ne constituent pas une liste de vos messages,
mais ils pourraient suffire à reconstituer mot pour mot des messages, même
longs, ou des parties de ceux-ci. Désactiver l’option dans les réglages
arrête l’apprentissage et conserve les compteurs. **Effacer les mots
appris** les supprime dans toutes les langues.

Dans **Réglages → Sauvegarde et restauration**, touchez **Créer une sauvegarde**
pour enregistrer un fichier `.voxtacta` sur la tablette, sur un disque externe
ou auprès d’un service proposé par le sélecteur de fichiers. **Le fichier
n’est pas chiffré et peut contenir des textes et des photos privés.**
Conservez-le en lieu sûr. **Restaurer une sauvegarde** permet de comparer
les contenus avant de remplacer toutes les grilles, les cartes, les images
et les réglages sur un iPad ou une tablette Android.

## Guide d’utilisation

Le [guide de VoxTacta en anglais](docs/USER_GUIDE.md) explique comment
[écrire un message](docs/USER_GUIDE.md#type-a-message),
[créer une grille](docs/USER_GUIDE.md#create-a-grid) et
[choisir une voix](docs/USER_GUIDE.md#choose-a-language-and-voice).

## Aide et contributions

Vous pouvez [signaler un problème ou proposer une amélioration sur GitHub](https://github.com/marcocrupi/VoxTacta/issues).
En cas de problème, indiquez le modèle de votre tablette, la version du système et
ce qui s’est passé. Utilisez des exemples fictifs et évitez de partager vos
messages ou vos photos personnelles.

Pour contribuer au code, consultez le [guide de développement en anglais](docs/DEVELOPMENT.md).

## Auteur et licence

[@marcocrupi](https://github.com/marcocrupi) a créé VoxTacta et en assure la maintenance.

[Licence Apache 2.0](LICENSE) · [Mentions relatives aux logiciels tiers](NOTICE)
