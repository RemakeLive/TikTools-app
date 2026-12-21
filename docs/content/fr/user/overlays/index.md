---
title: "Préparer des incrustations pour OBS"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: fr
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
translationRevision: "6c16b5c76f05ae7ff3479ead3a52826073d00c78cc55ce5718e9b7eafbe38de3"
order: 10
---

# Préparer des incrustations pour OBS {#prepare-overlays-for-obs}

## Objectif et prérequis {#goal-and-prerequisites}

Pour OBS, consultez **Overlays** (`tiktools.event-gateway`) dans **Plugins**. L’installation est facultative. Ignorer la suggestion ne modifie pas l’application.

## Concevoir et prévisualiser {#design-and-preview}

Dans l’application de bureau, ouvrez **Passerelle → Widgets**. L’éditeur intégré affiche un aperçu local des modèles sans script, même sans Event Gateway. Pour les aperçus avec script et la diffusion en direct dans OBS, démarrez l’extension.

## Sauvegarder dans le Cloud {#use-the-cloud-library}

Si votre compte le permet, sauvegardez le document dans le cloud depuis l’éditeur de bureau. Conservez l’original jusqu’à la vérification de la sauvegarde.

## Résultat attendu et état {#expected-result-and-status}

L’éditeur reste disponible dans l’application de bureau. La démo publique ne comprend pas l’éditeur.

## Récupération {#recovery}

Si la diffusion en direct ne fonctionne pas, vérifiez dans **Passerelle → Intégrations** qu’Event Gateway est en cours d’exécution. Conservez vos URL OBS actuelles.

## Détails de fonctionnement {#operational-details}

Les liens de documents utilisent `/widgets/cloud-overlay/#doc=<id>`. Les anciens liens peuvent contenir des identifiants. Gardez-les confidentiels.
