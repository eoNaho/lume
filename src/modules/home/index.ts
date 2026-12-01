import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { HomeScreen } from './HomeScreen';

/**
 * Início: saudação, livro em andamento e "quero ler".
 * O resto vem de outros módulos pelos slots `home.header` e `home.body`.
 */
export default defineModule({
  id: 'home',
  collections: [COLL.books],
  tabs: [{ name: 'Home', title: 'Início', titleKey: 'shell.tab.home', icon: 'home', order: 0, component: HomeScreen }],
});
