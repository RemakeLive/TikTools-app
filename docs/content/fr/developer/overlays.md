---
title: "SDK des widgets, passerelle et frontières des incrustations"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: fr
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "6c02029c6073690754d3dda71575f72e0e7aae40c2a5269c605c824155c45411"
translationRevision: "9fd978f4e64040bbe8e91c677cecc3727a4cc577b7ce91d565cea1534a2aa1f0"
order: 170
---

# SDK des widgets, passerelle et frontières des incrustations {#widget-sdk-gateway-and-overlay-boundaries}

## Objectif et prérequis {#goal-and-prerequisites}

Créer un widget partageant son rendu entre l’aperçu local et la sortie OBS.

## Ajouter un modèle {#add-a-template}

Dans l’application de bureau, ouvrez **Passerelle → Widgets**. L’éditeur intégré affiche un aperçu local des modèles sans script, même sans Event Gateway. Pour les aperçus avec script et la diffusion en direct dans OBS, démarrez l’extension.

Enregistrez un modèle Vue et copiez son URL OBS. Le navigateur charge le document par identifiant. Pour modifier un comportement, adaptez `src/widgets/runtime/behavior/factory.ts` et ses exemples dans le dépôt des plugins. Exécutez ces commandes dans ce dépôt.

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## Protocole de passerelle {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` possède l’authentification, les abonnements, le battement de vie, la reconnexion et le signalement de lacunes. Les widgets consomment des enveloppes métier canoniques, pas TikTok directement. Le point de terminaison des widgets est `/ws/widgets` ; il diffère de l’interface complète du client externe de passerelle. Analysez les enveloppes avec l’analyseur partagé et préservez les frontières des identifiants plutôt que de passer un jeton complet de passerelle par la WebView principale.

## Résultat attendu et état {#expected-result-and-status}

Avant la diffusion, testez dans OBS l’URL du document enregistré et les sources navigateur existantes.

## Récupération {#recovery}

Pour un aperçu local vide, examinez la durée de vie du contrôleur, les valeurs par défaut du schéma et le dimensionnement de la scène avant d’affaiblir la politique d’origine. Pour la sortie en direct, examinez la santé de la passerelle, l’identifiant de widget et les lacunes explicites. Un test Chromium sans interface ne prouve pas la validation d’une source navigateur OBS. Le [SDK des widgets](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) et les tests du protocole partagé sont les références actuelles d’implémentation.

## Détails de fonctionnement {#operational-details}

Exécutez le test de la passerelle réelle dans le dépôt des plugins avec Rust et Chromium. Vérifiez ensuite l’URL dans OBS avec des événements en direct.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
