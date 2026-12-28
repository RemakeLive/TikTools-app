import { bonusId } from '@/web-app/browser-action-ids.ts';
import { defineHostedAction } from '../model/define-hosted-action.ts';

export default defineHostedAction({
  id: 'webBonus',
  typeId: bonusId,
  icon: 'coins',
  card: {
    en: ['Award bonus points', 'Add 10 points for !hello.'],
    es: ['Dar puntos extra', 'Suma 10 puntos por !hello.'],
    pt: ['Dar pontos extras', 'Dê 10 pontos por !hello.'],
    fr: ['Attribuer des points bonus', 'Ajoutez 10 points pour !hello.'],
    ja: ['ボーナスポイントを付与', '!hello で10ポイント追加します。'],
    zh: ['奖励积分', '发送 !hello 可额外获得 10 分。'],
  },
  general: {
    en: ['Name the bonus', 'Enter “Hello bonus” and keep the action enabled.'],
    es: ['Nombra el premio', 'Escribe «Premio al saludo» y deja activa la acción.'],
    pt: ['Nomeie o bônus', 'Digite “Bônus de saudação” e mantenha a ação ativa.'],
    fr: ['Nommer le bonus', 'Saisissez « Bonus de bienvenue » et gardez l’action active.'],
    ja: ['報酬に名前を付ける', '「挨拶ボーナス」と入力し、アクションを有効にしておきます。'],
    zh: ['命名奖励', '输入“问候奖励”并保持操作启用。'],
  },
  settings: {
    en: ['Add 10 points', 'Choose 10. With 1 base point per message, the viewer earns 11.'],
    es: ['Suma 10 puntos', 'Elige 10. Si el chat ya da 1 punto, el espectador recibe 11.'],
    pt: ['Some 10 pontos', 'Escolha 10. Com 1 ponto por mensagem, o espectador ganha 11.'],
    fr: ['Ajouter 10 points', 'Choisissez 10. Avec 1 point par message, le spectateur en gagne 11.'],
    ja: ['10ポイント追加', '10を選びます。コメントの基本点が1なら合計は11です。'],
    zh: ['加 10 分', '选择 10。若每条消息基础分为 1 分，观众共得 11 分。'],
  },
  verify: {
    en: ['Link the command', 'Save and follow the !hello guide. Only live matches change scores.'],
    es: ['Vincula el comando', 'Guarda y sigue la guía !hello. Solo los eventos en directo cambian el saldo.'],
    pt: ['Vincule o comando', 'Salve e siga o guia !hello. Só eventos ao vivo alteram o saldo.'],
    fr: ['Associer la commande', 'Enregistrez et suivez le guide !hello. Seul le direct modifie les scores.'],
    ja: ['コマンドと関連付ける', '保存して !hello のガイドに進みます。得点が変わるのは配信中だけです。'],
    zh: ['关联指令', '保存后按 !hello 教程操作。只有直播中的匹配才会改变积分。'],
  },
});
