# cours-largage — consignes pour Claude

Appli web (PWA, sans serveur ni compilation) : animation de profil d'un largage, pour les cours de parachutisme (brevet C, BPA). Sorties de l'avion, chute, ouverture, écarts entre paras. Elle illustre un cours ; elle ne prépare pas un vrai largage.
En ligne : https://henrinls.github.io/cours-largage/ (GitHub Pages, branche main). Auteur et utilisateur : Henri. Textes de l'appli et commentaires en français.
Pas de carte, pas de téléchargement de vents, aucun fichier commun avec trace-isv, setup-psv, prepo-pa et vecteur-largage. Seul point commun recopié : les titres `h3` collés sous les onglets (fin d'app.js et de style.css).

Ce fichier est la mémoire du projet : y ajouter chaque règle donnée par Henri et chaque piège rencontré. Le dépôt est public : jamais de jeton, de mot de passe ni d'information personnelle ici.

## Début de session
- Un seul emplacement de travail : `Documents/02-Parachutisme/07-Applis para (conception)/cours-largage/cours-largage`. S'il manque, cloner là. Jamais de travail dans un dossier temporaire. Ne pas toucher aux autres fichiers d'Henri autour.
- `git status`, `git pull`, puis lire ce fichier. Modifications non commitées : le dire à Henri avant de continuer.
- Copie temporaire trouvée : vérifier qu'elle ne contient rien de non commité ou non poussé ; ne pas la supprimer sans l'accord d'Henri. Dans un clone partiel (`--depth 1`), « ahead 1, behind 1 » peut être une fausse alerte : regarder si le commit est déjà publié.
- Ne jamais modifier le dépôt d'une autre appli. Si un changement les concerne aussi, donner à Henri le texte exact à coller dans leurs sessions.

## Rôle des fichiers
| Fichier | Rôle |
|---|---|
| index.html | page unique : dessin, boutons, panneau (onglets Largage et Paramètres), boîte de dialogue |
| app.js | toute l'appli : réglages (`DEF`, `S`), migrations, physique (`simCore`), dessin (`draw`), animation, configurations, panneau |
| style.css | mise en page, petits écrans compris |
| sw.js | service worker : réseau d'abord, cache au bout de 3,5 s ou hors ligne (`APP_CACHE`, `APP_FILES`) |
| manifest.webmanifest, icon-*.png | installation sur l'écran d'accueil |
| README.md | présentation publique |

Dans app.js : `S` = état enregistré (localStorage, clé `cl.state`) ; `DEF` = valeurs par défaut ; `SIM` = résultat du calcul ; `simulate()` recalcule, `draw()` dessine à l'instant `tNow`, `changed()` = enregistrer + recalculer + redessiner ; `BUILTIN` = les 11 configurations de base.

## Publier une version
1. Numéro : 3e chiffre = correction ; 2e = nouvelle fonction ou ergonomie visible ; 1er = refonte.
2. Changer l'ancien numéro partout : `VERSION` dans app.js, `APP_CACHE` (`cl-app-v…`) dans sw.js, les 2 `?v=` d'index.html (style.css et app.js). Puis chercher l'ancien numéro (grep) dans ces trois fichiers : il ne doit rester que dans des commentaires.
3. Nouveau fichier : l'ajouter à index.html (avec `?v=`) **et** à `APP_FILES` de sw.js.
4. `node --check app.js` et `node --check sw.js`.
5. Essai dans un navigateur sans écran (Playwright), format téléphone (390 × 844), service worker bloqué : aucune erreur JS, et le changement vérifié. Pas de banc d'essai dans ce dépôt. node n'est pas installé sur le Mac : créer un venv dans un dossier jetable, `pip install playwright`, puis `launch(channel="chrome")` (le Chrome d'Henri, rien d'autre à télécharger) ; le node pour `--check` est dans `…/site-packages/playwright/driver/node`.
6. Commit « vX : … », push sur main (accès GitHub dans le trousseau ; s'il est refusé, le jeton a sans doute expiré : le dire à Henri, ne jamais lui demander de le coller), puis vérifier la publication : `https://api.github.com/repos/henrinls/cours-largage/actions/runs?per_page=1` avec curl (« success » sur le bon commit ; `gh` n'est pas installé sur le Mac) et `VERSION` dans https://henrinls.github.io/cours-largage/app.js.
7. Dire à Henri : la version, ce qui a changé, la cause du bug, ce que Claude a choisi lui-même, ce qui n'a pas pu être testé.

Un commit qui ne touche que CLAUDE.md ou README.md ne change pas la version.
Tous les commits sont signés « Claude » (`noreply@anthropic.com`), jamais au nom d'Henri. C'est réglé dans le clone de son Mac ; dans un nouveau clone, le refaire : `git config --local user.name Claude` et `git config --local user.email noreply@anthropic.com`.

## Vocabulaire
- Types de para : **vertical** = FF (tête en bas) ; **à plat** = VR ; **élève** = à plat, ouverture plus haute, pictogramme avec un E. FF et VR servent dans les noms de configurations et les règles.
- « Temps entre sorties » (s) ; « écart » = distance **horizontale** entre deux paras qui se suivent, au même instant.
- « Auto » = temps entre sorties calculé ; « Optimisé », « Règle », « Règle simple » = trois façons de l'allonger ; « largage uniforme » = aucune des trois.
- « Face au vent » = avion vers la droite (`S.dir = 'R'`) ; « vent dans le dos » = vers la gauche (`'L'`).
- « Configuration » = paras, vent, sens, vitesse, hauteur, temps entre sorties. De base (non supprimables) ou d'Henri (`S.configs`).
- Points numérotés : même numéro = même instant ; le dernier s'appelle « fin ».

## Règles de calcul à ne pas changer
- **Chute, à garder cohérente avec vecteur-largage** : sortie à vitesse verticale nulle, environ 300 m perdus en 10 s, puis 50 m/s (à plat et élève). Ici v = vt·tanh(t/T), T calé par `calibT` pour perdre `d10` en 10 s : 300 m et 46 m/s à 10 s, puis la vitesse tend vers 50. vecteur-largage intègre la traînée : 314 m et 47 m/s à 10 s (avion à 70 kt). Ce petit écart est normal. Vertical : 75 m/s, 450 m en 10 s.
- Ouverture : 1 000 m, élève 1 500 m ; freinage régulier jusqu'à 4 m/s sur 100 m. Sous voile : aucune vitesse propre, le para dérive avec le vent.
- Projection : le para sort à la vitesse air de l'avion, freiné par une traînée quadratique (k = g / vt²), comme dans vecteur-largage.
- Vent : 4 tranches égales du sol à la hauteur de largage (`w[0]` = la plus basse) ; il vient de la droite. Saisi positif, `windAt` le renvoie négatif. Le vent de côté ne compte pas.
- Deux seuils à ne pas confondre : **300 m** (`gap`) = séparation voulue, pour Auto ; **250 m** (`redGap`) = rouge en dessous.
- Auto = 300 m ÷ vitesse sol de l'avion (vent à la hauteur de largage), arrondi à la seconde au-dessus, 60 s au plus. Il ne tient pas compte des types : FF puis VR passe au rouge même par vent nul (9 s, 205 m).
- Optimisé : on ne réduit **jamais** le temps de base ; on allonge seulement les couples au rouge, en secondes entières (deux valeurs de suite sans rouge, 120 s au plus).
- Règle (`ruleAdd`, `ruleKt`) : FF devant un para plus lent, + 2 s + 1 s par 3 kt d'écart de vent entre le haut et le sol. Règle simple (`simplePct`) : + 50 %. Les autres couples gardent le temps de base. Règle simple peut laisser du rouge (FF puis VR, vent décroissant : 23 s, 230 m) : les trois sont là pour être comparées.
- Écart affiché dès la sortie du second. La règle des 10 s après cette sortie (`countAfter`) ne sert qu'à la distance rouge gardée à l'écran et à Optimisé.
- Ces quatre valeurs sont dans les Paramètres depuis la v0.14.0, et le texte des boutons les suit (`syncOpt`).
- L'écart d'un couple est figé quand ses deux paras ont ouvert. L'animation s'arrête à l'ouverture du dernier.

## Affichage voulu par Henri
- Une distance rouge par couple (la plus petite) ; à la fin, toutes les distances en bas, au-dessus des ronds numérotés de la couleur des paras.
- Le bouton de sens montre toujours le temps de base, même en Optimisé ou en Règle. Changer le sens ne marque pas la configuration « (modif.) » (`dirChanged`). Les Paramètres non plus : ils ne font pas partie d'une configuration (`CFG_INPUTS`, v0.14.0).
- Une configuration n'enregistre pas la méthode active (Optimisé, Règle, Règle simple) : elle reste telle quelle quand on en charge une autre, pour comparer (choix d'Henri).
- Un seul bouton lecture / pause ; la barre d'avancement remplace le ralenti et reste en pause au relâché.
- Supprimés, ne pas remettre sans demande : option moniteur, enregistrement des vents seuls, mètres entre les sorties en haut du dessin, message au chargement d'une configuration (il cachait les distances du bas).

## Pièges à ne pas réintroduire
- Sens et vent : les libellés face au vent / vent dans le dos ont déjà été inversés (corrigé en v0.2.2).
- Nombres affichés : `fmtInt` groupe avec U+00A0 ; pas `toLocaleString` (espace fine de 3 px sur iPhone, v0.13.1).
- Temps entre sorties saisi avec une décimale : arrondir au-dessus dans Optimisé et les règles, jamais au plus près (8,4 s devenait 8 s, v0.13.1).
- Valeurs par défaut : `cl.state` l'emporte sur `DEF`. Changer une valeur de `DEF` ne touche donc pas ceux qui ont déjà ouvert l'appli : il faut une migration, comme `windsV5`. Un nouveau champ dans `types` n'y arrive pas non plus (fusion par type entier).
- Renommer ou changer un vent tout prêt : `BUILTIN` le cherche par son nom, et les configurations d'Henri en gardent une copie (à migrer aussi).
- Nouveau réglage : `DEF`, champ dans index.html, `reg(…)`, et la liste de `resetParams`.
- Barre tirée au bout : se caler sur `SIM.tEnd` exactement, sinon les distances de fin ne s'affichent pas.
- Place réservée en haut et en bas du dessin : voir `bounds()` avant d'ajouter une ligne, sinon elle tombe sur l'échelle ou les boutons.
- Tailles fixes : la place du E reste réservée dans `pictoSVG`, et le temps affiché en haut garde une longueur constante.
- À chaque suppression d'un élément d'interface, chercher (grep) les textes d'aide qui le citent.

## Manière de travailler avec Henri
- Répondre en français, franc et bref : les commentaires d'abord, le livrable en dernier.
- Il dicte : corriger les erreurs de dictée sans le signaler.
- Quand il veut seulement discuter, pas de code.
- Questions et arbitrages : toujours sous forme de questionnaire à boutons (outil AskUserQuestion), la réponse conseillée en premier ; jamais une question perdue dans le texte.
- Une valeur arbitraire va dans les Paramètres, pas en dur.
- Un bug vu en passant : le corriger et le lui dire.
