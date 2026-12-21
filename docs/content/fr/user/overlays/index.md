---
title: "Préparer des incrustations pour OBS"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: fr
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "805fcbfb99a92e7e6cc1b8224350d9a7e452d134046802c1551aafd5461e7afd"
translationRevision: "93382f7bf384482374fabe025a9c34479a2a39ce8800ee6007d3855b89dbcc31"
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

L’application de bureau ne comprend ni éditeur ni aperçu intégré. La démo publique ne comprend pas l’éditeur.

## Récupération {#recovery}

Si la page manque, vérifiez la version et l’activation dans **Plugins**. Conservez les URL OBS existantes.

## Détails de fonctionnement {#operational-details}

Les liens de documents utilisent `/widgets/cloud-overlay/#doc=<id>`. Les anciens liens peuvent contenir des identifiants. Gardez-les confidentiels.
