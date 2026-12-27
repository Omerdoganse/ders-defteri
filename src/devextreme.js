// DevExtreme kurulumu: tema, Türkçe metinler ve lisans anahtarı.
import 'devextreme/dist/css/dx.fluent-next.blue.light.css';
import config from 'devextreme/core/config';
import {loadMessages,locale} from 'devextreme/localization';
import turkish from 'devextreme/localization/messages/tr.json';
import themes from 'devextreme/ui/themes';
import {licenseKey} from './devextreme-license';

config({licenseKey}); // Anahtar yokken DevExtreme deneme bildirimini gösterir.
loadMessages(turkish);
locale('tr');

export function setMode(dark){
  document.documentElement.classList.toggle('dx-theme-mode-dark',dark);
  themes.refreshMode();
}
