// DevExtreme kurulumu: tema, Türkçe metinler ve lisans anahtarı.
import 'devextreme/dist/css/dx.fluent-next.blue.light.css';
import './devextreme.css';
import config from 'devextreme/core/config';
import {loadMessages,locale} from 'devextreme/localization';
import turkish from 'devextreme/localization/messages/tr.json';
import themes from 'devextreme/ui/themes';
import {licenseKey} from './devextreme-license';

config({licenseKey}); // Anahtar yokken DevExtreme deneme bildirimini gösterir.
loadMessages(turkish);
locale('tr');

// Tema kütüphanesi yalnızca ilk DevExtreme bileşeni açıldığında yüklenir.
const refresh=()=>themes.refreshMode();
window.addEventListener('ders-tema',refresh);
if(import.meta.hot)import.meta.hot.dispose(()=>window.removeEventListener('ders-tema',refresh));
