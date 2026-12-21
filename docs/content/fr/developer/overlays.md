---
title: "SDK des widgets, passerelle et frontières des incrustations"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: fr
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "1b664e5100eacab64666cf2b0a615568eae75a28cb281df6f62e36ce16f0cfa2"
order: 170
---

# SDK des widgets, passerelle et frontières des incrustations {#widget-sdk-gateway-and-overlay-boundaries}

## Objectif et prérequis {#goal-and-prerequisites}

Créer un widget partageant son rendu entre l’aperçu local et la sortie OBS. Utilisez la chaîne Vue installée et comprenez les [événements](events.md). L’aperçu local ne nécessite ni passerelle ni identifiant de compte. La sortie de widgets en direct nécessite le plugin event-gateway installé séparément et son identifiant limité aux widgets.

## Ajouter un modèle {#add-a-template}

L’application est distribuée sans Event Gateway ni les ressources du navigateur OBS. L’aperçu local reste disponible.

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

Les aperçus locaux intégrés et le SDK des widgets sont implémentés. L’édition d’incrustation Cloud et le code source `cloud-overlay` existent, mais la validation OBS réelle, la couverture des illustrations/sources en direct et l’application de paquets gardent des limites. Overlay Changes est un travail ultérieur non fusionné. Rankings reste masqué dans la navigation normale malgré l’existence du code du widget de classement.

## Récupération {#recovery}

Pour un aperçu local vide, examinez la durée de vie du contrôleur, les valeurs par défaut du schéma et le dimensionnement de la scène avant d’affaiblir la politique d’origine. Pour la sortie en direct, examinez la santé de la passerelle, l’identifiant de widget et les lacunes explicites. Un test Chromium sans interface ne prouve pas la validation d’une source navigateur OBS. Le [SDK des widgets](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) et les tests du protocole partagé sont les références actuelles d’implémentation.

## Détails de fonctionnement {#operational-details}

Exécutez le test de la passerelle réelle dans le dépôt des plugins avec Rust et Chromium. Vérifiez ensuite l’URL dans OBS avec des événements en direct.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
