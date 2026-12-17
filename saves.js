import { backup, download, profiles } from './profiles.js';

const messages = {
    en: ['Saves and settings', 'Transferring the selected profile to play.lithiumengine.org in this browser. The original stays here.', 'Close other game tabs. Download a copy for each game folder, then restore it on the new site.', 'Download backup', 'No saves found in this browser profile.', 'Could not read the profile. Check storage permissions.'],
    uk: ['Збереження й налаштування', 'Переношу вибраний профіль на play.lithiumengine.org у цьому браузері. Оригінал залишиться тут.', 'Закрий інші вкладки з грою. Завантаж копію для кожної папки гри й віднови її на новому сайті.', 'Завантажити копію', 'У цьому профілі браузера немає збережень.', 'Не вдалося прочитати профіль. Перевір доступ до сховища.'],
    ru: ['Сохранения и настройки', 'Переношу выбранный профиль на play.lithiumengine.org в этом браузере. Оригинал останется здесь.', 'Закрой другие вкладки с игрой. Скачай копию для каждой папки игры и восстанови её на новом сайте.', 'Скачать копию', 'В этом профиле браузера нет сохранений.', 'Не удалось прочитать профиль. Проверь доступ к хранилищу.'],
    fr: ['Sauvegardes et réglages', 'Transfert du profil sélectionné vers play.lithiumengine.org dans ce navigateur. L’original reste ici.', 'Ferme les autres onglets du jeu. Télécharge une copie pour chaque dossier de jeu et restaure-la sur le nouveau site.', 'Télécharger une copie', 'Aucune sauvegarde dans ce profil de navigateur.', 'Lecture impossible. Vérifie les autorisations de stockage.'],
    de: ['Spielstände und Einstellungen', 'Das ausgewählte Profil wird in diesem Browser auf play.lithiumengine.org übertragen. Das Original bleibt hier.', 'Schließe die anderen Spieltabs. Lade für jeden Spielordner eine Sicherung herunter und stelle sie auf der neuen Website wieder her.', 'Sicherung herunterladen', 'In diesem Browserprofil sind keine Spielstände vorhanden.', 'Profil konnte nicht gelesen werden. Prüfe den Speicherzugriff.'],
};
const language = [new URL(location.href).searchParams.get('lang'), ...navigator.languages, 'en']
    .map(tag => tag?.split('-')[0]).find(code => Object.hasOwn(messages, code));
document.documentElement.lang = language;
const [title, moving, hint, label, empty, failed] = messages[language];
document.querySelector('h1').textContent = title;
const info = document.querySelector('#info');
const result = document.querySelector('[role=status]');
const launcher = 'https://play.lithiumengine.org';

if (window.top === window && window.opener && location.hash === '#transfer') {
    info.textContent = moving;
    async function receive(event) {
        if (event.origin !== launcher || event.source !== window.opener ||
            event.data?.type !== 'lithium-export-v1') return;
        window.removeEventListener('message', receive);
        let blob = null;
        try {
            blob = await backup(event.data.folder);
        } catch {
            result.textContent = failed;
        }
        event.source.postMessage({ type: 'lithium-backup-v1', blob }, launcher);
    }
    window.addEventListener('message', receive);
    window.opener.postMessage({ type: 'lithium-ready-v1' }, launcher);
} else if (window.top === window) {
    info.textContent = hint;
    const picker = document.querySelector('select');
    const button = document.querySelector('button');
    button.textContent = label;
    try {
        const folders = await profiles();
        for (const folder of folders) picker.add(new Option(folder, folder));
        if (folders.length) picker.hidden = button.hidden = false;
        else result.textContent = empty;
    } catch {
        result.textContent = failed;
    }
    button.onclick = async () => {
        const folder = picker.value;
        button.disabled = true;
        result.textContent = '';
        try {
            const blob = await backup(folder);
            if (blob) download(folder, blob);
            else result.textContent = empty;
        } catch {
            result.textContent = failed;
        } finally {
            button.disabled = false;
        }
    };
}
