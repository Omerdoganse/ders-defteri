import {homedir} from 'node:os';
import {join} from 'node:path';

// Kayıtlar proje klasöründen ve OneDrive'dan ayrı durur. Klasör yoksa openDB oluşturur.
export const localDatabase=()=>join(homedir(),'DersDefteri','dersler.db');
