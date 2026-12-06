import type { LumeModule } from '@/core/module';
import admin from './admin';
import bookDetail from './book-detail';
import collections from './collections';
import dictionary from './dictionary';
import explore from './explore';
import files from './files';
import home from './home';
import library from './library';
import notes from './notes';
import ranking from './ranking';
import readAloud from './read-aloud';
import reminder from './reminder';
import review from './review';
import themes from './themes';
import reader from './reader';
import settings from './settings';
import stats from './stats';
import sync from './sync';
import bookManage from './book-manage';
import backup from './backup';
import onlineMetadata from './online-metadata';
import serverLibrary from './server-library';
import updates from './updates';
import queroLer from './quero-ler';
import search from './search';
import isbnScan from './isbn-scan';
import libraryDiagnostics from './library-diagnostics';
import firstSteps from './first-steps';
import homeWidget from './home-widget';
import pdfCovers from './pdf-covers';
import audiobook from './audiobook';
import audiobookshelf from './audiobookshelf';
import opdsClient from './opds-client';
import organizador from './organizador';

/**
 * LISTA DE MÓDULOS DO APP.
 * Para ligar uma função nova: crie a pasta em src/modules/<nome>, exporte `defineModule({...})`
 * e acrescente aqui. Para desligar: comente a linha. Nada mais precisa mudar.
 */
export const modules: LumeModule[] = [
  library,
  home,
  explore,
  stats,
  notes,
  bookDetail,
  reader,
  collections,
  settings,
  sync,
  files,
  ranking,
  reminder,
  themes,
  admin,
  bookManage,
  backup,
  onlineMetadata,
  serverLibrary,
  updates,
  queroLer,
  dictionary,
  review,
  readAloud,
  search,
  isbnScan,
  libraryDiagnostics,
  firstSteps,
  homeWidget,
  pdfCovers,
  audiobook,
  audiobookshelf,
  opdsClient,
  organizador,
];
