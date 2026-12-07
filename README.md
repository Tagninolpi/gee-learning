# GEE · Révision (site statique)

Application de révision pour l'exam GEE1 (Fablet, Paz-Vinas, Varaldi), pensée pour le téléphone en portrait.

## Lancer en local
    python3 -m http.server 8000   # puis ouvrir http://localhost:8000
(le double-clic sur index.html ne marche pas : le site lit des fichiers JSON.)

## Mettre en ligne (GitHub Pages)
    git init && git add . && git commit -m "GEE"
    git branch -M main
    git remote add origin <URL_DU_DEPOT>
    git push -u origin main
Puis Settings → Pages → Branch main / root.

## Données
`data/index.json` liste les cours ; chaque `data/<cours>.json` contient des groupes :
`{ titre, connaissances:[n° de consigne], relier:[{terme,def}], ordres:[{titre,etapes,leurres}],
classements:[{titre,colonnes:[{nom,elements}]}], qcm:[{q,bonne,fausses,expl}], intrus:[{titre,vraies,fausse,expl}] }`
Mécaniques : relier, remettre dans l'ordre (cartes en trop), classer, question à choix, trouver l'intrus.
