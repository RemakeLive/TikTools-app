---
title: "Préparer des incrustations pour OBS"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: fr
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "fdd3923e34f52e6d28e2f6e7e868aae4c83092841735dd38a43a6a6daef4d64e"
translationRevision: "e6087388753032e1f7fdd46175553b56c9e102b8046ff30c8ad4067e18ee2f9f"
order: 10
---

# Préparer des incrustations pour OBS {#prepare-overlays-for-obs}

## Objectif et prérequis {#goal-and-prerequisites}

Pour OBS, consultez **Overlays** (`tiktools.event-gateway`) dans **Plugins**. L’installation est facultative. Ignorer la suggestion ne modifie pas l’application.

## Concevoir et prévisualiser {#design-and-preview}

Si votre extension propose un éditeur, choisissez un document, enregistrez vos modifications et testez la source navigateur dans OBS.

## Sauvegarder dans le Cloud {#use-the-cloud-library}

Conservez les documents et les sauvegardes lors des mises à jour. Vérifiez que votre extension peut restaurer une copie avant de modifier l’original.

## Résultat attendu et état {#expected-result-and-status}

L’extension fournit sa propre page. La démo publique ne propose pas cet éditeur.

## Récupération {#recovery}

Si la page manque, vérifiez la version et l’activation dans **Plugins**. Conservez les URL OBS existantes.

## Détails de fonctionnement {#operational-details}

Les liens de documents utilisent `/widgets/cloud-overlay/#doc=<id>`. Les anciens liens peuvent contenir des identifiants. Gardez-les confidentiels.
