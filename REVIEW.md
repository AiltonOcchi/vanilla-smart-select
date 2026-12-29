# Revisão técnica — vanilla-smart-select

## Resumo executivo

A biblioteca tem arquitetura clara (core + adapters + components + managers) e uma superfície pública bem definida. A maioria dos achados é de natureza pontual: **bugs reais de comparação de tipos** que quebram caminhos comuns (remover tag em multi-select com IDs numéricos, sincronização do `<select>` original), **um método duplicado** que sobrescreve o comportamento desejado (`ResultsList.clear`), **gerenciamento frágil de "loading more"** em scroll infinito, e **ausência total de testes** apesar do `npm test` estar configurado para Jest. ESLint v9 com config legada também tende a quebrar de cara. Não há sinais de problemas estruturais profundos, apenas pontos a refinar.

---

## 🔴 Crítico

### 1. ✅ `ResultsList.clear()` está definido duas vezes — a segunda definição vence

[src/components/ResultsList.js:158-165](src/components/ResultsList.js#L158-L165) define um `clear()` que zera `this.results`, `this.flatResults` e `this.highlightedIndex`. Logo abaixo, [src/components/ResultsList.js:213-220](src/components/ResultsList.js#L213-L220) redefine `clear()` sem zerar `flatResults`. Como JS deixa a última declaração vencer, a primeira é morta.

**Impacto:** Após `clear()`, `flatResults` ainda referencia os itens anteriores. `getHighlighted()` ([L199-L208](src/components/ResultsList.js#L199-L208)) pode retornar item "fantasma" e `KeyboardManager._navigate` pode operar sobre estado incorreto. Também invalida o uso explícito feito em [ResultsAdapter.update()](src/adapters/ResultsAdapter.js#L171) para o caminho de "input too short".

**Sugestão:** Remover a segunda definição e manter apenas a versão completa (que zera `flatResults`).

**Resolvido** no commit `fix: remove duplicate ResultsList.clear() definition (REVIEW item 1)`. O lint (`no-dupe-class-members`) flagrou o bug durante a migração do ESLint (Lote 1) e o fix foi adiantado. Lote 3 do plano de execução fica **absorvido pelo Lote 1**; numeração dos lotes seguintes é mantida.

---

### 2. ✅ Remoção de tag em multi-select falha para IDs numéricos

Em [src/adapters/SelectionAdapter.js:86](src/adapters/SelectionAdapter.js#L86):

```js
const item = this.dataAdapter.current().find((item) => item.id === id);
```

`id` vem de `e.target.dataset.id`, que é **sempre string**. Se `item.id` for número (caso comum em dados vindos de API), o `===` nunca casa e o item não é removido — mas o handler já chamou `e.stopPropagation()`, então o clique também não reabre o dropdown. Resultado: a "✕" simplesmente não funciona.

Os outros pontos do código que comparam id pelo dataset usam `String(item.id) === String(id)` (ex.: [VanillaSmartSelect._findItemById](src/core/VanillaSmartSelect.js#L699), [ResultsAdapter._findItemById](src/adapters/ResultsAdapter.js#L423)).

**Impacto:** Botão de remover quebrado para datasets reais; UX bloqueada sem erro no console.

**Sugestão:** Padronizar comparação por `String(item.id) === String(id)` aqui também.

**Resolvido** no commit `fix: coerce ids to string when crossing dataset/option.value boundaries`. Teste de regressão em [__tests__/numeric-ids.test.js](__tests__/numeric-ids.test.js) caso (a).

---

### 3. ✅ `DataAdapter._updateElement` desselecciona opções com IDs numéricos

Em [src/adapters/DataAdapter.js:298-310](src/adapters/DataAdapter.js#L298-L310):

```js
const selectedIds = this.selection.map((item) => item.id);
options.forEach((option) => {
  const value = option.value || option.text;
  option.selected = selectedIds.includes(value);
});
```

`option.value` é sempre string; `selectedIds` pode conter números (vide normalização em [_normalizeItem](src/adapters/DataAdapter.js#L147), que mantém o `id` original). `Array.prototype.includes` faz comparação estrita, então `[1].includes("1")` é `false`.

**Impacto:** Quando dados são fornecidos via `data: [{id: 1, text: ...}]`, o `<select>` original (fonte da verdade prometida no CLAUDE.md) **nunca recebe `selected=true`**. Frameworks que leem `element.value` ou `serializeArray()` em formulários recebem valor errado, e `checkValidity()` para `required` falha mesmo quando há seleção.

Também há um `value || option.text` redundante e divergente da lógica em `_normalizeOption`.

**Sugestão:** Coagir para string nos dois lados (`selectedIds.map(String).includes(option.value)`) e remover o fallback divergente.

**Resolvido** no commit `fix: coerce ids to string when crossing dataset/option.value boundaries`. O fallback `|| option.text` foi removido junto: investigação confirmou que era dead code (HTMLOptionElement.value já cai no text por spec, e options com `value=""` são filtradas como placeholder antes de chegar na seleção). Teste de regressão em [__tests__/numeric-ids.test.js](__tests__/numeric-ids.test.js) caso (d).

---

### 4. ✅ `loadMore()` esconde o spinner por timer fixo de 500 ms, independente da resposta AJAX

[src/adapters/ResultsAdapter.js:347-372](src/adapters/ResultsAdapter.js#L347-L372):

```js
this._updateWithAjax(this.currentSearchTerm, true);
...
this._loadMoreTimeout = setTimeout(() => {
  this.hideLoadingMore();
  this.isLoadingMore = false;
}, 500);
```

O spinner é escondido em 500 ms fixos. Se a API responde em 200 ms, o usuário vê o "loading more..." por 300 ms a mais sem motivo. Se responde em 1.5 s, o spinner some, **mas `isLoadingMore` também é resetado** — um novo scroll-near-bottom dispara outro `loadMore()` antes da página anterior chegar, levando a páginas duplicadas/perdidas e race condition (o `currentSearchToken` não cobre o caso de `append=true`).

> **Nota (race do `currentSearchToken`):** `currentSearchToken` ([ResultsAdapter.js:264](src/adapters/ResultsAdapter.js#L264)) é regenerado a cada chamada de `_updateWithAjax`, inclusive em `loadMore()`. Se o usuário pressionar tecla durante uma página em voo, a página em voo é descartada via token, mas `isLoadingMore` permanece `true` por causa do timer fixo. Os dois bugs interagem e devem ser corrigidos juntos.

**Impacto:** Resultados duplicados ou pulados em scroll infinito sob latência maior que 500 ms; flicker visual em latências baixas.

**Sugestão:** Resetar `isLoadingMore` e esconder o spinner no `.then()`/`.catch()` de `_updateWithAjax` (passando uma flag/promise back), não em `setTimeout`. Tratar token + estado de loading na mesma estrutura.

**Resolvido** no commit `fix(results): tie loadMore lifecycle to promise instead of fixed 500ms timer`. `_updateWithAjax` agora retorna a chain; `loadMore` faz `.finally()` na promise para liberar gate e esconder spinner em sucesso, erro **e** descarte por token. `_loadMoreTimeout` virou dead code e foi removido (constructor + destroy). Side effect (também no commit body): `.catch` em modo `append` deixou de wipar UI, preservando páginas anteriores em erro transiente. Testes em [__tests__/loadmore-race.test.js](__tests__/loadmore-race.test.js): (a) gate não destrava por tempo, (b) erro destrava por evento, (c) descarte por token destrava por evento. Nota do antigo item 14 (race do `currentSearchToken` interagindo com o timer fixo) foi absorvida nesta resolução.

---

### 5. ✅ Listener `invalid` no `<select>` original nunca é removido em `destroy`

[src/core/VanillaSmartSelect.js:257-259](src/core/VanillaSmartSelect.js#L257-L259) registra `this.element.addEventListener("invalid", ...)` mas o handler não é guardado nem removido no [destroy](src/core/VanillaSmartSelect.js#L820-L876). Como `destroy()` mantém o `<select>` original no DOM (só remove o container customizado), múltiplos ciclos `init → destroy → init` (ex.: SPAs que reaproveitam markup) acumulam handlers e estado obsoleto continua respondendo.

**Impacto:** Memory leak silencioso em SPAs; comportamento errático ao re-instanciar.

**Sugestão:** Salvar a referência do handler em propriedade e fazer `removeEventListener` em `destroy()`.

**Resolvido** no commit `fix(core): remove invalid listener from <select> on destroy`. Handler armazenado em `this._invalidHandler` no `_bindEvents`, removido via `removeEventListener` em `destroy()` antes de restaurar `display`. Teste em [__tests__/invalid-listener-cleanup.test.js](__tests__/invalid-listener-cleanup.test.js): 3 ciclos init/destroy/init no mesmo `<select>`, dispatch único de `invalid` → `_onInvalid` chamado 1 vez (antes do fix: 3).

---

## 🟡 Importante

### 6. ✅ `VanillaSmartSelect.open()` emite `OPEN` antes do dropdown estar realmente aberto

[src/core/VanillaSmartSelect.js:413-417](src/core/VanillaSmartSelect.js#L413-L417):

```js
this.emit(EVENTS.OPENING);   // → DropdownAdapter abre
this.emit(EVENTS.OPEN);      // → ResultsAdapter dispara AJAX baseado em isOpen
this.trigger(this.element, EVENTS.OPEN);
```

Hoje funciona porque `DropdownAdapter` registra-se em `OPENING` e abre síncrono — então quando `OPEN` é emitido, `isOpen()` já retorna `true`. Mas o contrato `OPENING` (preparando) → abre → `OPEN` (aberto) está invertido: a abertura efetiva é colateral ao evento de "preparação". Qualquer listener externo que prevenir `OPENING` para impedir abertura **não funcionará** (os handlers internos rodam antes ou ao mesmo tempo) e a dependência de ordem dentro do `EventEmitter` é frágil.

Some-se a isso que a mesma rotina mistura DOM event cancelável (`trigger(... OPENING ...)`) com `emit(OPENING)` interno — listeners DOM que chamam `preventDefault` cancelam, mas `emit` ignora o resultado.

**Impacto:** Dívida arquitetural; API pública de `vs:opening` cancelável é parcialmente teórica; race conditions latentes se a abertura virar assíncrona no futuro (animação, etc.).

**Sugestão:** Inverter responsabilidades: `open()` chama explicitamente `dropdownAdapter.open()` e só depois emite `OPEN`. `OPENING` fica como evento informativo cancelável (já é via `trigger`). Mesma lógica para `close`.

**Resolvido:** branch `fix/remaining-review-items`. `open()`/`close()` chamam o `DropdownAdapter` e o `AccessibilityManager` diretamente; o adapter não escuta mais `OPENING`/`CLOSING`. Antes, `instance.off('vs:opening')` impedia o dropdown de abrir. A ordem observável foi mantida de propósito: quem escuta `vs:opening`/`vs:closing` pelo emitter continua vendo o dropdown já aberto/fechado. Testes em [dropdown-lifecycle.test.js](__tests__/dropdown-lifecycle.test.js).

---

### 7. ✅ `escapeMarkup` declarado no defaults mas nunca consumido — templates com string vão direto para `innerHTML`

[utils/template.js:41](src/utils/template.js#L41) seta `targetElement.innerHTML = customContent` com comentário "developers are responsible for sanitizing". A opção `escapeMarkup` ([defaults.js:35](src/constants/defaults.js#L35)) está nas defaults mas **não é consumida em lugar algum** do código. O usuário que confia no nome da opção espera escape automático e não recebe.

**Impacto:** XSS plausível com template + dados não confiáveis (resposta AJAX não sanitizada interpolada em `templateResult` retornando string); opção morta no defaults induz a erro de uso.

**Decisão tomada — opção híbrida (compat-first, plano de migração para v2.0):**

Contexto: a lib está em v1.0.4 e a documentação pública promete explicitamente "string HTML ou DOM" como retornos válidos de template. Trocar o default para escape real agora seria breaking change silenciosa em minor.

Critérios de implementação:
1. **`applyTemplate` passa a consumir `escapeMarkup`**: quando o template retorna string, aplicar `escapeMarkup(customContent)` antes do `targetElement.innerHTML = ...`. A função é injetada via parâmetro `options` (ou via referência ao `instance options`, conforme já estiver fluindo no resto do código — decido ao reler).
2. **Default atual mantido em `defaults.js`**: `escapeMarkup: (markup) => markup` (identidade) — comportamento idêntico ao v1.x. Zero quebra para quem já usa.
3. **Documentação imediata**: adicionar à seção "Convenções" do `CLAUDE.md` uma nota: *"templates que retornam string passam por `escapeMarkup`; default é identidade por compatibilidade com v1.x; v2.0 irá trocar para escape real"*.
4. **Documentação pública (README, API.md) NÃO é atualizada agora** — só registramos como pendência da v2.0 (ver "Pendências para v2.0" abaixo).

**Resultado prático:**
- v1.x: comportamento inalterado por default, mas integradores conscientes podem passar `escapeMarkup: (s) => s.replace(/[&<>"']/g, ...)` e ficar seguros.
- v2.0: trocar default para escape real (breaking change, com bump major previsto).

**Resolvido (compat-first)** no commit `feat(template): consume escapeMarkup option for string templates`. `applyTemplate` agora aplica `escapeMarkup(customContent)` antes do `innerHTML` quando a função é fornecida via `options.escapeMarkup`. Default em `defaults.js` permanece identidade. Componentes (`Selection`, `ResultsList`) cacheiam `escapeMarkup` no construtor junto com os templates e propagam a cada `applyTemplate`. Nota adicionada em CLAUDE.md → seção "Convenções". README/API.md não tocados (registrado em "Pendências para v2.0"). Testes em [__tests__/escape-markup.test.js](__tests__/escape-markup.test.js): (a) compat default identidade, (b) escape custom aplicado, (c) caminho HTMLElement bypass.

---

### 8. ✅ `_updateWithAjax(term, append=false)` reescreve `dataAdapter.setData` com a página atual

[ResultsAdapter.js:290](src/adapters/ResultsAdapter.js#L290): `this.dataAdapter.setData(this.accumulatedResults)`. Quando o usuário busca um termo novo, `accumulatedResults = results` (só a página 1). Itens previamente selecionados em buscas anteriores **somem do data store**, mas continuam em `dataAdapter.selection` — o que significa que `getSelected()` retorna o item, mas `_updateElement` não encontra a `<option>` correspondente e o `<select>` original perde o valor. A própria seleção visual continua funcionando porque `Selection` renderiza a partir de `selection`, mas a fonte da verdade diverge.

**Impacto:** Em forms tradicionais com AJAX + multi-select, o submit envia conjunto incompleto.

**Sugestão:** Mesclar (não substituir) os resultados AJAX no `dataAdapter`, ou criar `<option>` no `<select>` para itens selecionados que não estão na página atual.

**Resolvido** pelo item 24 (decisão D1), na branch `feat/native-select-sync`: itens selecionados que não estão na página atual ganham um `<option data-vs-generated>` e continuam sendo enviados. Teste "AJAX: the selected item is submitted and survives a later search" em [__tests__/native-select-sync.test.js](__tests__/native-select-sync.test.js).

---

### 9. ✅ `loadFromElement` reordena options/optgroups: grupos sempre vêm antes

[DataAdapter.js:38-81](src/adapters/DataAdapter.js#L38-L81) processa **primeiro** todos os `<optgroup>` e **depois** todas as `<option>` standalone. Se o HTML tiver standalone antes de optgroup, a ordem é invertida na renderização.

**Impacto:** UX inconsistente com o `<select>` nativo; quebra expectativa de quem mantém ordem semântica no HTML.

**Sugestão:** Iterar `this.$element.children` em ordem de documento e tratar cada nó conforme `tagName`.

**Resolvido** na branch `feat/native-select-sync`. `loadFromElement` percorre `select.children` em ordem de documento. Teste em [__tests__/native-select-sync.test.js](__tests__/native-select-sync.test.js) ("the list follows the order of the HTML"). **Mudança visível:** selects que misturam options soltas e optgroups passam a listar na ordem do HTML.

---

### 10. ✅ `addOption` muta o array retornado por `query()`

[VanillaSmartSelect.js:639-659](src/core/VanillaSmartSelect.js#L639-L659):

```js
const currentData = this.dataAdapter.query({ term: "" });
currentData.push(option);
this.dataAdapter.setData(currentData);
```

`DataAdapter.query` retorna **a referência interna** `this.data` ([DataAdapter.js:180](src/adapters/DataAdapter.js#L180)). O `push` muta o estado interno antes do `setData`. `setData` reconstrói via `_normalizeItem`, mas qualquer listener síncrono de `DATA_LOADED` que tenha guardado a referência anterior já vê o array contaminado.

**Impacto:** Acoplamento por referência mutável — bug latente quando alguém otimizar `setData` ou usuário fizer comparação por igualdade de array.

**Sugestão:** `query()` retornar cópia, ou `addOption` usar `[...current, option]`.

**Resolvido** na branch `feat/native-select-sync`. `addOption()` usa `DataAdapter.addItem()`, que cria um array novo. Teste em [__tests__/native-select-sync.test.js](__tests__/native-select-sync.test.js).

---

### 11. ✅ Handlers globais (`document` click, `window` resize/scroll) são únicos por instância — sem desduplicação

Cada instância de `VanillaSmartSelect` adiciona seus próprios listeners em `document`/`window` ([DropdownAdapter.js:144-148](src/adapters/DropdownAdapter.js#L144-L148)). Em páginas com 50+ selects (comum em formulários grandes), isso significa 50× listeners de `scroll` (com `capture: true`) chamados em cada pixel de scroll.

**Impacto:** Performance perceptível em scroll de páginas com muitos selects — cada handler chama `getBoundingClientRect` no anchor. O `_handleScroll` reposiciona apenas se aberto (curto-circuito), mas a chamada do handler ainda é paga.

**Sugestão:** Listener compartilhado (singleton estático na classe ou módulo) que itera só sobre instâncias com dropdown aberto.

**Resolvido:** branch `fix/remaining-review-items`. Em vez de um singleton, cada instância só registra os listeners de `document`/`window` enquanto o próprio dropdown está aberto e os remove ao fechar ou destruir. Uma página com 50 selects fechados tem zero listeners globais.

---

### 12. ✅ `DropdownAdapter.close()` força `focus()` no anchor mesmo quando o dropdown fechou por blur fora do componente

[DropdownAdapter.js:241](src/adapters/DropdownAdapter.js#L241): `this.anchorElement.focus()`. Se o usuário clicou em outro input para abandonar o componente, esse `focus()` rouba o foco de volta para o select.

**Impacto:** Quebra de Tab natural em formulários — o usuário sai do select com Tab, dropdown fecha, foco volta, segundo Tab vai para o próximo campo. Atrito real.

**Sugestão:** Só forçar foco se o evento de fechamento veio do teclado (ESC) ou se o foco atual está dentro do dropdown.

**Resolvido:** o caso do Tab já estava resolvido (`close({ focus: false })`, issue #8). Faltava o clique fora: clicar em outro campo fechava o dropdown e puxava o foco de volta. Agora o clique fora fecha sem devolver o foco quando ele já está em outro elemento; clique em área não focável continua devolvendo o foco à seleção. O `close()` programático **não mudou** (continua devolvendo o foco), porque esse comportamento está fixado por teste em [keyboard-non-searchable.test.js](__tests__/keyboard-non-searchable.test.js). Conferido no Chromium.

---

### 13. ✅ `BaseAdapter.trigger` descarta silenciosamente o 4º argumento (event options)

[BaseAdapter.trigger](src/adapters/BaseAdapter.js#L45-L49) aceita `(element, eventName, detail)` — apenas 3 parâmetros. `EventEmitter.trigger` aceita um quarto `options` (para configurar `bubbles`, `cancelable`, etc.). Adapters que tentem passar opções via `this.trigger(...)` têm o argumento descartado sem aviso.

**Impacto:** Inconsistência de API entre `instance.trigger(...)` e `adapter.trigger(...)`; configurar `bubbles: false` num adapter falha silenciosamente.

**Sugestão:** Encaminhar `...args` em `BaseAdapter.trigger`, ou documentar explicitamente que adapters usam apenas a forma simples.

---

## 🔵 Sugestão

### 14. Ausência total de testes apesar de Jest configurado

`npm test` roda mas reporta 0 testes; não há `__tests__/` nem `jest.config.*`; `package.json` declara `jest-environment-jsdom`. As regras de comparação de ID em vários pontos (achados 2, 3, 10) são exatamente o tipo de bug que um teste unitário simples pegaria.

**Sugestão:** Adicionar pelo menos uma suíte mínima cobrindo: seleção/clear, multi-select com IDs numéricos, AJAX append/replace, navegação por teclado em grupos, ciclo `init → destroy → init`.

---

### 15. ESLint v9 com config legada (`.eslintrc.js`)

ESLint 9 já usa flat config por padrão. O CLAUDE.md inclusive sinaliza isso. `npm run lint` provavelmente quebra sem `ESLINT_USE_FLAT_CONFIG=false`.

> **Nota (variáveis declaradas e não usadas):** ESLint funcionando pegaria automaticamente os pontos abaixo, sem precisar de itens separados:
> - [ResultsAdapter.js:89](src/adapters/ResultsAdapter.js#L89): `const index = parseInt(resultEl.dataset.index, 10);` declarado no `_clickHandler` mas não usado (dead code).
> - [ResultsList._renderItem](src/components/ResultsList.js#L128): `defaultText: item._isTag ? item.text : item.text` — ternário redundante (provavelmente vestígio de feature incompleta tipo `"Create '<tag>'"`).
> - [SearchBox.js:6](src/components/SearchBox.js#L6): `emptyElement` importado e não usado.

**Sugestão:** Migrar para `eslint.config.js`. Fazer este item primeiro destrava o feedback automático e absorve os nitpicks acima.

---

### 16. `cancelable: true` redundante em chamadas de `trigger`

[EventEmitter.trigger](src/core/EventEmitter.js#L109-L124) já default `cancelable: true`. Chamadas em `VanillaSmartSelect` passando `{cancelable: true}` explicitamente ([open](src/core/VanillaSmartSelect.js#L407), [close](src/core/VanillaSmartSelect.js#L439), [clear](src/core/VanillaSmartSelect.js#L530)) são redundantes. Nitpick — sem impacto funcional.

---

### 17. `template.js` importa `createElement` para um caminho onde `textContent` bastaria

Não é bug, mas o helper `_renderDefault` poderia usar `targetElement.textContent = text` no caso "with-wrapper" também (criando um span só quando necessário). Evita um import.

---

### 18. ID gerado para grupos pode colidir com IDs de itens

[DataAdapter.js:46](src/adapters/DataAdapter.js#L46): `id: \`group-${index}-${optgroup.label}\``. Se o usuário selecionar um item homônimo de um grupo (ex.: alguém faz `select("group-0-Frutas")`), o `_findItemById` casa com o grupo (que tem `children`) e tenta selecioná-lo como item. Improvável mas possível.

**Sugestão:** IDs de grupo prefixados com algo não-conflitante (ex.: `__group__0`) e excluí-los em `_findItemById` para `select()`.

---

### 19. `BaseAdapter.$element` viola convenção sem jQuery

A property é prefixada com `$` (convenção jQuery) embora seja `HTMLElement` puro. Pode confundir contribuidores.

**Sugestão:** Renomear para `element` ou `el`.

---

### 20. UI: SVG do indicador de dropdown com `stroke="#888"` hardcoded

[Selection.js:165](src/components/Selection.js#L165): `stroke="#888"`. Não respeita o tema (default/material/etc.) nem `currentColor`, então em fundo escuro fica invisível e em tema customizado destoa.

**Sugestão:** Trocar por `stroke="currentColor"` e controlar via CSS (`.vs-selection__arrow svg { color: ... }`).

---

### 21. UX: `placeholder` vazio + nenhuma seleção = combobox renderiza só a seta, sem affordance textual

`renderPlaceholder` ([Selection.js:40-60](src/components/Selection.js#L40-L60)) só adiciona o placeholder se `placeholder` truthy. Para `placeholder: ""` (default) o usuário vê uma caixa vazia com a seta — ergonomia ruim e quebra altura quando comparado ao select nativo.

**Sugestão:** Render mínimo com `&nbsp;` ou `min-height` no CSS para garantir altura consistente.

---

### 22. `aria-hidden="true"` no `<select>` original com `display:none` é redundante

[VanillaSmartSelect.js:155-156](src/core/VanillaSmartSelect.js#L155-L156). Elementos com `display:none` já são removidos da árvore acessível; `aria-hidden` adicional é ruído.

---

### 23. Mistura de strings literais e funções nos language packs com fallbacks hardcoded em inglês

Várias chaves do language pack são strings em alguns locales e funções em outros. Há fallbacks `|| "Loading..."`, `|| "1 result available"` espalhados pelo código quando a chave não existe ou não é função no locale escolhido.

**Sugestão:** Consolidar contrato: todas as chaves são strings ou funções; fallback único centralizado.

---

## Perguntas / pontos a investigar

- **Busca exclui itens `disabled`** ([SearchManager.js:43-46](src/managers/SearchManager.js#L43-L46) retorna `false` se `item.disabled`): combina mal com `KeyboardManager._navigate` (que pula disabled mas espera vê-los na lista) e com `ResultsList._renderItem` (que renderiza com classe visual). Ao filtrar, o usuário não vê o item disabled — pode ser intencional (busca = relevância) ou um bug de UX. Decidir contrato e documentar.
- **`closeOnSelect` em multi-select**: O comportamento atual mantém o dropdown aberto independentemente da opção em multi-select ([ResultsAdapter.js:610-619](src/adapters/ResultsAdapter.js#L610-L619)). Isso é intencional, ou deveria-se respeitar `closeOnSelect: true` mesmo em multi?
- **`val(null)` vs `val("")`**: Ambos chamam `clear()` ([VanillaSmartSelect.js:352](src/core/VanillaSmartSelect.js#L352)), o que pode ser surpreendente quando `""` é um valor válido de uma `<option value="">Nenhum</option>`. É proposital?
- **`_isPlaceholder` e `id === ""`**: A mesma lógica de placeholder considera `id === ""` placeholder, mas em multi-select com tagging seria possível querer um ID empty?
- **`focus()` automático após fechamento** (item 12): confirmar se há um teste manual ou intenção que justifica devolver foco mesmo quando o dropdown fecha por clique fora.
- **`maximumSelectionLength` exibe mensagem via `_showLimitMessage` mas só em multi-select**: e se um dia limitar single via `_validate`?

---

## Achados durante execução

- **Refinamento opcional do `eslint.config.js`** (Lote 1): `globals.jest` está aplicado a todos os arquivos. Refinamento futuro — separar em blocos por `files: ['src/**/*.js']` e `files: ['__tests__/**/*.js']` para isolar globals de teste do código de produção. Não bloqueante.
- **Smoke test acopla a propriedades com prefixo `_`** (Lote 1): `__tests__/smoke.test.js` afirma sobre `_isInitialized` e `_vanillaSmartSelect` (convenção de privados). Aceitável para smoke, mas precisa revisita se qualquer lote futuro renomear essas propriedades.
- **Prettier vs ESLint — formatação delegada ao Prettier** (Lote 1): a config legada do ESLint declarava 9 regras de formatação que conflitavam com a saída do Prettier (`indent`, `quotes`, `semi`, `comma-dangle`, `linebreak-style`, `array-bracket-spacing`, `object-curly-spacing`, `space-before-function-paren`, `arrow-spacing`). `npm run lint` nunca passou limpo nesse estado. Removidas no flat config; ESLint agora cuida só de qualidade. **Pendência:** garantir `prettier --check` em CI ou pre-commit hook para evitar drift de formatação. Considerar `eslint-config-prettier` como devDep numa próxima rodada.
- ✅ **Chave `dropdownCssClass` duplicada em `defaults.js`** (Lote 1): linhas 13 e 40 declaravam o mesmo default (string vazia). JS pegava só a última. Resolvido removendo a duplicata (linha 40).
- **`showError(error)` engolia o erro AJAX silenciosamente** (Lote 1): parâmetro recebido mas nunca logado. `_updateWithAjax` catch nunca pega o erro original porque `AjaxAdapter` resolve com `{results: [], pagination}` mesmo em falha — então o único caminho com o erro real era `showError`. Resolvido com `console.error("AJAX error:", error)` no início da função.
- **Regex em `removeDiacritics` dispara `no-control-regex`** (Lote 1): a range usada como pre-filter inclui o caractere NUL (codepoint 0) por design — é um filtro barato pra pular ASCII básico antes de consultar o map de diacríticos. Comportamento intencional (emojis e scripts não-latinos passam intactos via `|| char`). Resolvido com `eslint-disable-next-line` + comentário explicativo no JSDoc.
- **`scrollIntoView` não implementado em jsdom** (Lote 1B): qualquer teste que toque `ResultsList.highlight` (e por consequência `KeyboardManager._navigate`, auto-highlight em `update`, etc.) precisa do stub adicionado em [__tests__/setup.js](__tests__/setup.js). Não é bug da lib (browsers reais implementam) — nota operacional para escrever testes futuros.
- ✅ **`unselect(id)` público falha em IDs com tipo divergente** (Lote 2): [VanillaSmartSelect.js:606](src/core/VanillaSmartSelect.js#L606) usava `i.id === id`. Mesmo padrão do REVIEW item 2 mas em outra entrada da API pública (chamar `unselect("1")` com `data:[{id:1, ...}]` não removia). Resolvido junto com item 2 no commit `fix: coerce ids to string when crossing dataset/option.value boundaries`. Regressão em [__tests__/numeric-ids.test.js](__tests__/numeric-ids.test.js) caso (b).
- ✅ **`_removeItemById` usa `==` (loose equality)** (Lote 2): [VanillaSmartSelect.js:725](src/core/VanillaSmartSelect.js#L725). Funciona para IDs típicos mas destoa do padrão `String(...) === String(...)` usado no resto do mesmo arquivo, e abre brecha para edge cases de coerção (ex.: `0 == ""`). Resolvido junto. Cobertura (sem regressão estrita, já passa com `==`) em [__tests__/numeric-ids.test.js](__tests__/numeric-ids.test.js) caso (c).
- **Versão hardcoded em ~30+ arquivos da doc** (Lote release 1.0.5): `docs/en/*.html`, `docs/pt/*.html`, `README.md`, `README.pt-BR.md` e `src/index.js` carregam a string da versão (`v1.0.4` → `v1.0.5`) inline em sidebars, badges, CDN URLs e JSDoc. A cada release alguém precisa fazer substituição em massa. Considerar centralizar (ex.: `docs/js/version.js` lido por um pequeno script de injeção, ou um pre-build que regenera as páginas a partir de templates). Dívida operacional, não breaking — não precisa esperar v2.0.
- **Opções cacheadas vs. `Options.set()` em runtime** (Lote 3): `templateSelection`, `templateResult` e `escapeMarkup` são lidos uma vez no construtor de `Selection`/`ResultsList` e cacheados em propriedades `_cachedXxx`. O padrão é coerente entre as três opções. Mas `Options.set(key, value)` ([core/Options.js:152](src/core/Options.js#L152)) é uma superfície pública (mesmo não documentada) que funciona para `disabled`/`multiple`/`language` (têm fluxos de refresh — `enable`/`disable`/`updateLanguage`) e é **silenciosamente ineficaz** para opções cacheadas: o usuário chama `instance.options.set('templateSelection', novaFn)`, não recebe erro, mas renderizações futuras continuam usando a função antiga. Não é bug — é design (runtime change não é suportado). Mas é trap latente. Candidato a documentar explicitamente em v2.0, ou a expor um método `update()` genérico que invalide caches.

---

## Segunda rodada de revisão — v1.0.6 (2026-12-28)

Análise completa de `src/` sobre o commit `0c210f3`. Os números de linha abaixo valem para esse commit. A numeração continua a da primeira rodada (itens 1–23).

**Como ler cada item**

- **Evidência:** `confirmado` = reproduzido em jsdom com uma sonda temporária; `leitura` = deduzido do código, ainda sem reprodução.
- **Compat:** `patch` = correção sem mudança de contrato; `minor` = acrescenta comportamento ou API; `decisão` = depende de uma das decisões D1–D6 no fim desta seção.
- Ao concluir um item, marcar com ✅ e citar o commit e o arquivo de teste, como na primeira rodada.

Os itens 6 e 8 a 13 da primeira rodada continuam abertos e entram nos lotes abaixo onde se encaixam.

---

### 🔴 Crítico

#### 24. ✅ `<select>` nativo não é sincronizado quando o item não tem `<option>`

[src/adapters/DataAdapter.js:298-315](src/adapters/DataAdapter.js#L298-L315) só marca `selected` em options que já existem. Com `data: [...]`, AJAX, tags ou `addOption()` não existe `<option>` correspondente.

**Evidência (confirmado):** `data: [{id: 1}, {id: 2}]` + `val(1)` → `val()` devolve `1`, `select.value` é `""`, `select.options.length` é `0`, `FormData` vazio. Em AJAX com `required`, `checkValidity()` devolve `false` mesmo com item selecionado. `selected: true` em itens de `data` também é ignorado (`val()` inicial devolve `null`), porque `loadInitialSelection` só lê o DOM.

**Impacto:** o formulário é enviado sem o campo; `required` nunca valida.

**Sugestão:** criar e remover `<option>` para itens sem elemento (marcados com um data attribute `data-vs-*` para distinguir dos originais). Em AJAX, manter options só para os itens selecionados. Honrar `selected: true` de `data` no init.

**Compat:** decisão (D1).

**Resolvido:** decisão D1, na branch `feat/native-select-sync`. `DataAdapter._syncElement()` cria um `<option data-vs-generated="item">` para cada item selecionado que não tem `<option>` e o remove quando o item deixa de estar selecionado. Nada é criado para itens não selecionados, e as options do integrador nunca são adicionadas, removidas ou reordenadas. `selected: true` em `data` e em `addOption()` passa a ser honrado (sem eventos no init). As options geradas ficam no `destroy()` para o select manter o valor; a reinicialização as reaproveita. Testes em [__tests__/native-select-sync.test.js](__tests__/native-select-sync.test.js).

#### 25. ✅ Loop infinito no teclado quando todos os itens estão desabilitados

[src/managers/KeyboardManager.js:222-236](src/managers/KeyboardManager.js#L222-L236): a guarda contra loop compara `newIndex === currentIndex`, mas `currentIndex` é `-1` quando nada está destacado, então nunca é igual.

**Evidência (confirmado):** select com duas options `disabled`, dropdown aberto, seta ↓ → o processo não retorna (morto por timeout de 15 s).

**Impacto:** trava a aba do navegador.

**Sugestão:** limitar o laço ao número de itens (contador de passos) em vez de comparar com o índice inicial.

**Compat:** patch.

**Resolvido:** commit `026bdda` (lote 5). O laço de navegação é limitado ao número de itens. Regressão em [disabled-items.test.js](__tests__/disabled-items.test.js).

#### 26. ✅ Debounce da busca local: Enter rápido seleciona item errado; Esc rápido deixa filtro fantasma

[src/adapters/DropdownAdapter.js:116-134](src/adapters/DropdownAdapter.js#L116-L134): `searchDelay` (default 250 ms) é aplicado também à busca local, e o debounce nunca é cancelado nem antecipado.

**Evidência (confirmado):**
- Digitar "bra" e Enter após 100 ms numa lista Apple/Brazil/Cherry → seleciona `a` (Apple), porque a lista ainda não foi filtrada.
- Digitar "che", Esc após 100 ms, reabrir → campo de busca vazio, lista mostra só "Cherry". O `QUERY ""` do `close()` roda antes do `QUERY "che"` atrasado.

**Sugestão:** antecipar (flush) a busca pendente antes de tratar Enter e cancelar o debounce no `close()` e no `destroy()`. Não exige mudar o default de `searchDelay`.

**Compat:** patch.

**Resolvido:** commit `742b4d9` (lote 6). Enter antecipa a busca pendente (`debounce().flush()`); `close()`, `destroy()` e a seleção em multi-select a cancelam. Em AJAX, Enter com busca pendente envia a requisição e não seleciona. O default de `searchDelay` não mudou. Regressão em [search-debounce.test.js](__tests__/search-debounce.test.js). **Resíduo:** em AJAX, Enter com a requisição já enviada e ainda sem resposta continua selecionando o destaque da busca anterior; resolvido no lote 7 (`ResultsAdapter.isSearchPending()`).

#### 27. ✅ Paginação AJAX se perde ao reabrir ou selecionar

[src/adapters/ResultsAdapter.js:252-256](src/adapters/ResultsAdapter.js#L252-L256) só zera `currentPage` quando o termo muda.

**Evidência (confirmado):**
- Abrir, `loadMore()` (lista `p1-*` + `p2-*`), fechar, reabrir → a requisição sai com `page: 2` e a lista fica só com `p2-*`.
- Cada seleção dispara uma requisição extra, pelo listener de `SELECT` em [ResultsAdapter.js:135-137](src/adapters/ResultsAdapter.js#L135-L137).
- Após `loadMore`, `highlightedIndex` volta a `-1`; a próxima seta ↓ vai ao índice 0 (a lista pula para o topo).

**Evidência (leitura):** em erro de `loadMore`, `AjaxAdapter` resolve com `{results: [], pagination: {more: false}}`, então `hasMore` vira `false` e a paginação morre até o termo mudar. O `.catch` de `_updateWithAjax` que "preserva páginas" nunca recebe o erro de rede.

**Sugestão:** toda chamada sem `append` recomeça da página 1; não refazer a busca remota em `SELECT`/`UNSELECT` (basta re-renderizar o que já está acumulado); preservar o destaque em modo `append`; em erro de página, restaurar `currentPage` e `hasMore`. Absorve o item 8 da primeira rodada.

**Compat:** patch.

**Resolvido:** commit `66722d7` (lote 7). Toda requisição que não é `loadMore` recomeça da página 1; reabrir busca o termo que está na caixa de busca; `SELECT`/`UNSELECT` não refazem a busca remota; o destaque sobrevive ao `loadMore`; página que falha mantém as já carregadas e pode ser repetida. Resolve também o item 8 da primeira rodada. Regressão em [ajax-pagination.test.js](__tests__/ajax-pagination.test.js).

#### 28. ✅ Itens desabilitados podem ser selecionados

- [src/adapters/ResultsAdapter.js:111-117](src/adapters/ResultsAdapter.js#L111-L117) destaca qualquer `.vs-result` no `mouseover`, inclusive desabilitado, e `selectItem` não verifica `disabled`.
- [src/adapters/DataAdapter.js:88-103](src/adapters/DataAdapter.js#L88-L103) lê só `option.disabled`, que não reflete `<optgroup disabled>`.

**Evidência (confirmado):** hover no item desabilitado + Enter → `val()` e `select.value` passam a `b`. Clique em option dentro de `<optgroup disabled>` → selecionada.

**Sugestão:** não destacar itens desabilitados no hover; recusar `disabled` em `selectItem`; propagar o `disabled` do optgroup aos filhos em `loadFromElement`.

**Compat:** patch.

**Resolvido:** commit `026bdda` (lote 5). Hover não destaca item desabilitado; `selectItem` e Enter recusam `disabled`; `<optgroup disabled>` propaga aos filhos. Regressão em [disabled-items.test.js](__tests__/disabled-items.test.js).

#### 29. ✅ Select desabilitado continua editável

[src/core/VanillaSmartSelect.js:96-100](src/core/VanillaSmartSelect.js#L96-L100) define `isDisabled` no init mas a classe só é aplicada em `disable()`, que retorna cedo quando já está desabilitado. [src/adapters/SelectionAdapter.js:69-98](src/adapters/SelectionAdapter.js#L69-L98) não consulta `isDisabled`.

**Evidência (confirmado):** `<select disabled>` no init → sem `vs-container--disabled`, `tabindex="0"`, sem `aria-disabled`. Clique no × de uma tag remove o item; clique no × de limpar zera a seleção.

**Sugestão:** aplicar o estado visual e ARIA no init e em `enable()`/`disable()` (`aria-disabled`, `tabindex="-1"`); ignorar cliques de remover e limpar quando desabilitado.

**Compat:** patch.

**Resolvido:** commit `039014a` (lote 5). `_applyDisabledState()` aplica classe, `aria-disabled` e `tabindex` no init e em `enable()`/`disable()`; os botões de remover e limpar são ignorados enquanto desabilitado. A opção `disabled: true` passou a desabilitar também o `<select>`. A API programática continua funcionando. Regressão em [disabled-select.test.js](__tests__/disabled-select.test.js).

---

### 🟡 Importante

#### 30. ✅ Clicar em "criar tag" não faz nada

[src/adapters/ResultsAdapter.js:97-106](src/adapters/ResultsAdapter.js#L97-L106) procura o item clicado em `dataAdapter.query()`, onde a tag ainda não existe.

**Evidência (confirmado):** clique na linha `.vs-result--tag` → `val()` continua `[]`. Enter funciona (usa `flatResults`), mas a tag cai no item 24 (não vai para o `<select>`).

**Sugestão:** resolver o item clicado pelo índice em `flatResults`, como o teclado faz. Depende do item 24 para a tag chegar ao formulário.

**Compat:** patch.

**Resolvido:** commit `01f420d` (branch `fix/results-selection-state`). O clique resolve o item por `flatResults`, como o Enter. A tag selecionada continua sem `<option>` no `<select>` nativo: isso é o item 24. Regressão em [results-selection-state.test.js](__tests__/results-selection-state.test.js).

#### 31. ✅ `clear()` inconsistente com `select()`/`unselect()`

[src/core/VanillaSmartSelect.js:528-561](src/core/VanillaSmartSelect.js#L528-L561).

**Evidência (confirmado):**
- `clear()` dispara só `change` nativo e `vs:clear`; não emite `vs:change` (nem interno, nem DOM). `addCustomValidation` e `_updateValidationState` escutam `vs:change` e não rodam.
- Select simples sem option vazia: após `clear()`, `val()` é `null`, a UI mostra o placeholder e `select.value` é `"a"` (o navegador volta à primeira option).

**Sugestão:** emitir `vs:change` no `clear()`. Para o segundo ponto, ver D3.

**Compat:** decisão (D2, D3).

**Resolvido:** decisões D2 e D3. `clear()` emite `vs:change` (interno e DOM, `{ value }`) depois de `vs:clear`, só quando havia seleção e o `vs:clearing` não foi cancelado; `val([...])` limpa sem esse `vs:change` extra, para não gerar um evento intermediário novo. Em select simples sem option vazia, a limpeza insere um `<option value="" data-vs-generated="empty">` no início (só nesse momento, nunca no init), removido ao selecionar de novo e no `destroy()`.

#### 32. ✅ `removeOption()` não remove a seleção nem o `<option>`

[src/core/VanillaSmartSelect.js:674-694](src/core/VanillaSmartSelect.js#L674-L694).

**Evidência (confirmado):** `removeOption('a')` com `a` selecionado → `val()` continua `a`; `select.options` continua `[a, b]`. `addOption({id: 'z'})` + `select('z')` → `val()` é `z`, `select.value` é `a`.

**Sugestão:** tratar junto com o item 24 e com o item 10 da primeira rodada (`addOption` muta o array de `query()`).

**Compat:** decisão (D1).

**Resolvido:** `removeOption()` desseleciona o item antes (emite `vs:unselect` e `vs:change`), remove do `data` e remove o `<option>` do select. `addOption()` não muta mais o array devolvido por `data()` (item 10 da primeira rodada) e não toca no select: a option só é criada quando o item é selecionado.

#### 33. ✅ Sem sincronização de fora para dentro

**Evidência (confirmado):** `form.reset()` → nativo volta a `a`, `val()` continua `b`. `select.value = 'a'` + `change` → `val()` continua `b`. Não há método público para reler o DOM.

**Sugestão:** escutar `reset` do formulário; expor `refresh()` que relê options e seleção do `<select>`. Reagir ao `change` nativo exige cuidado para não entrar em laço com o `change` que o próprio `_updateElement` dispara.

**Compat:** minor.

**Resolvido:** decisão D11, na branch `feat/external-sync`. Novo método público `refresh()` (relê options e seleção do `<select>`, sem eventos; mantém itens de `addOption()` e, com `data`, só relê a seleção). A instância escuta o `reset` do formulário (volta ao estado inicial no tick seguinte, respeitando `preventDefault`) e o `change` nativo disparado por código externo (o `change` da própria lib é marcado e ignorado; sem diferença de valor é no-op). Listeners removidos no `destroy()`. `MutationObserver` ficou de fora, como decidido. Testes em [__tests__/external-sync.test.js](__tests__/external-sync.test.js).

#### 34. ✅ Combobox sem nome acessível; `<label for>` não funciona

**Evidência (confirmado):** `.vs-selection` não tem `aria-label` nem `aria-labelledby`. As opções `ariaLabel` e `ariaDescribedBy` nunca são lidas.

**Evidência (leitura):** `<label for="id">` aponta para o `<select>` oculto; clicar no label não foca o componente.

**Sugestão:** ligar `aria-labelledby` ao label do select quando existir; aplicar `ariaLabel`/`ariaDescribedBy`; clique no label foca a seleção.

**Compat:** minor.

**Resolvido:** commit `7094cc1` (branch `fix/a11y-accessible-name`). Nome: opção `ariaLabel`, depois `aria-labelledby` e `aria-label` do próprio select, depois seus `<label>` (label sem `id` recebe um, removido no `destroy`). Descrição: opção `ariaDescribedBy`, depois `aria-describedby` do select. Clique no label foca o combobox, sem abrir. Regressão em [accessible-name.test.js](__tests__/accessible-name.test.js).

#### 35. ✅ `aria-selected` nunca é atualizado

[src/components/ResultsList.js:112](src/components/ResultsList.js#L112) usa `item.selected`, copiado no carregamento e nunca alterado.

**Evidência (confirmado):** multi-select, `select('b')` → todas as linhas continuam `aria-selected="false"`. O CSS de item selecionado ([themes/default.css:87](src/styles/themes/default.css#L87)) depende desse atributo, então o item escolhido não fica marcado.

**Sugestão:** derivar `aria-selected` da seleção atual do `DataAdapter` a cada render.

**Compat:** patch (muda o visual: o item selecionado passa a aparecer marcado).

**Resolvido:** commit `01f420d` (branch `fix/results-selection-state`). `ResultsList.setSelectedIds()` recebe a seleção atual e atualiza as linhas no lugar, sem re-render; `ResultsAdapter` sincroniza em `SELECT`, `UNSELECT` e `CLEAR`. Regressão em [results-selection-state.test.js](__tests__/results-selection-state.test.js).

#### 36. ✅ `transport` customizado sem `.abort` quebra a segunda busca

[src/adapters/AjaxAdapter.js:56-58](src/adapters/AjaxAdapter.js#L56-L58) chama `this.currentRequest.abort()` sem verificar. [API.md:808](API.md#L808) documenta só `=> Promise`.

**Evidência (confirmado):** transport que devolve uma Promise comum, segunda busca com a primeira pendente → `TypeError: this.currentRequest.abort is not a function`, engolido pelo `emit`; a segunda requisição nunca sai.

**Evidência (leitura):** nas linhas 76 e 107, a requisição antiga zera `currentRequest` mesmo quando já existe uma mais nova, então a mais nova deixa de ser abortável e seu `AJAX_SUCCESS` pode esconder o "carregando" de uma terceira.

**Evidência (confirmado, lote 4):** o mesmo `TypeError` é lançado por `destroy()` ([AjaxAdapter.js:222-225](src/adapters/AjaxAdapter.js#L222-L225)) quando há uma requisição pendente desse tipo de transport.

**Sugestão:** chamar `abort` só se for função; zerar `currentRequest` apenas se ainda for a mesma requisição.

**Compat:** patch.

**Resolvido:** commit `5c14260` (lote 7). `abort()` passou a ser opcional; `currentRequest` só é zerado pela própria requisição; rejeição sem objeto de erro não lança mais. Regressão em [ajax-transport.test.js](__tests__/ajax-transport.test.js). **Resíduo:** uma requisição não abortável que responde depois de superada ainda emite `vs:ajaxSuccess` e pode esconder o "carregando" da requisição mais nova.

#### 37. ✅ `text` numérico renderiza linha em branco e quebra a busca

[src/adapters/DataAdapter.js:152](src/adapters/DataAdapter.js#L152) preserva o tipo; `createElement` ([src/utils/dom.js:35](src/utils/dom.js#L35)) só aceita filho string; [src/managers/SearchManager.js:50](src/managers/SearchManager.js#L50) chama `.toLowerCase()`.

**Evidência (confirmado):** `data: [{id: 1, text: 2024}]` → linhas com texto vazio; ao buscar, `TypeError: item.text.toLowerCase is not a function`.

**Sugestão:** normalizar `text` para string em `_normalizeItem` (DataAdapter e AjaxAdapter).

**Compat:** patch.

**Resolvido:** commit `32882e3` (lote 6). `text` é normalizado para string em `DataAdapter` e `AjaxAdapter` (`0` passa a ser `"0"`; ausente ou `null` vira `""`); o fallback de `id` mantém o valor original. Regressão em [numeric-text.test.js](__tests__/numeric-text.test.js).

#### 38. ✅ `multiple: true` em `<select>` sem atributo `multiple`

**Evidência (confirmado):** `val(['a', 'b'])` → UI e `val()` mostram `[a, b]`; `select.selectedOptions` tem só `b`.

**Sugestão:** ver D4.

**Compat:** decisão (D4).

**Resolvido:** decisão D4. `multiple: true` em `<select>` simples define `element.multiple = true` no init e desfaz no `destroy()`.

#### 39. ✅ `_autoHighlightFirst` usa índice de topo em vez do índice plano

[src/adapters/ResultsAdapter.js:531-541](src/adapters/ResultsAdapter.js#L531-L541) chama `highlight(i)` para itens soltos; `i` não conta os filhos dos grupos anteriores.

**Evidência (confirmado):** grupo com `g1` e `g2` desabilitados seguido de `x` e `y` → destaca `g2` (desabilitado) em vez de `x`. Agravado pelo item 9 da primeira rodada (grupos sempre vêm antes).

**Sugestão:** percorrer `flatResults` e destacar o primeiro não desabilitado.

**Compat:** patch.

**Resolvido:** commit `026bdda` (lote 5). `_autoHighlightFirst` percorre a lista na ordem renderizada; `_getFlatIndexForGroupChild` foi removido. Regressão em [disabled-items.test.js](__tests__/disabled-items.test.js).

---

### 📦 Empacotamento e documentação

#### 40. ✅ Build UMD perde os named exports

[src/index.js:65-68](src/index.js#L65-L68) atribui `window.VanillaSmartSelect = classe` dentro do bundle, sobrescrevendo o objeto de exports que o wrapper UMD acabou de criar.

**Evidência (confirmado):** carregando `dist/vanilla-smart-select.js`, `window.VanillaSmartSelect` é a classe e `.getLanguage`, `.EVENTS` e `.default` são `undefined`. A mesma atribuição roda nos builds ESM e CJS, como efeito colateral de import.

**Sugestão:** manter a classe como global (é o contrato atual) e pendurar os named exports nela como propriedades estáticas; mover a atribuição para `index.browser.js`.

**Compat:** minor.

**Resolvido:** decisão D10, na branch `feat/packaging-and-docs`. Os named exports ficam também como propriedades estáticas da classe (`VanillaSmartSelect.getLanguage`, `.EVENTS`, `.KEYS`, `.i18n` etc.), atribuídas em `src/index.js`; conferido no `dist/vanilla-smart-select.min.js` gerado. A opção `language` e `updateLanguage()` aceitam também o código do locale (`'pt-BR'`). Testes em [__tests__/packaging.test.js](__tests__/packaging.test.js).

#### 41. ✅ README manda importar um subpath que não existe

[README.md:285](README.md#L285) e [README.md:609](README.md#L609) usam `import { getLanguage } from 'vanilla-smart-select/i18n'`. O `exports` do `package.json` só tem `.` e `./style.css`.

**Evidência (confirmado):** `ERR_PACKAGE_PATH_NOT_EXPORTED`.

**Sugestão:** corrigir a doc para importar da raiz (já exporta `getLanguage`). Conferir `README.pt-BR.md` e `docs/`.

**Compat:** patch (só doc).

**Resolvido:** commit `5535e38` (branch `fix/packaging-and-init`). README em inglês e português importam `getLanguage` da raiz do pacote. [dist-builds.test.js](__tests__/dist-builds.test.js) verifica que todo import do pacote nos READMEs está no `exports`.

#### 42. ✅ Importar o pacote sem `navigator` lança erro

[src/constants/defaults.js:69](src/constants/defaults.js#L69) chama `detectBrowserLanguage()` no import; [src/i18n/index.js:59](src/i18n/index.js#L59) acessa `navigator` sem verificar.

**Evidência (confirmado):** `require` do build CJS sem `navigator` global → `navigator is not defined`. Afeta SSR em Node 18 e 20 (`engines` declara `>=18`).

**Sugestão:** `detectBrowserLanguage()` devolve `"en"` quando `navigator` não existe.

**Compat:** patch.

**Resolvido:** commit `430cc75` (branch `fix/packaging-and-init`). `detectBrowserLanguage()` devolve `"en"` sem `navigator`. Conferido também com `require` do build CJS após `delete globalThis.navigator`. Regressão em [init-robustness.test.js](__tests__/init-robustness.test.js).

#### 43. ✅ Opções documentadas e nunca lidas

`dropdownParent`, `dropdownCssClass`, `dropdownAutoWidth`, `ariaLabel`, `ariaDescribedBy`, `onChange`, `onSelect`, `onUnselect`, `debug` aparecem em `defaults.js` e na documentação, sem nenhum uso em `src/`. `onInit` é usado e não está documentado nem em `defaults.js`.

**Evidência (confirmado por busca no código).**

**Sugestão:** ver D5. `ariaLabel`/`ariaDescribedBy` já entram no item 34.

**Compat:** decisão (D5).

**Resolvido:** decisão D5, na branch `feat/documented-options`. Implementados: `onChange(value)`, `onSelect(item)`, `onUnselect(item)` (com `this` = instância), `dropdownCssClass` e `dropdownParent` (elemento ou seletor; se não resolver, avisa no console e usa o padrão). `ariaLabel`/`ariaDescribedBy` já tinham sido implementados no item 34. `onInit` entrou em `defaults.js`. `dropdownAutoWidth` e `debug` continuam em `defaults.js` (remover seria mudança no bag `DEFAULTS`) e saem só da documentação. Testes em [__tests__/documented-options.test.js](__tests__/documented-options.test.js).

#### 44. ✅ Eventos documentados e nunca emitidos

`vs:selecting` e `vs:unselecting` constam em `constants/events.js` e na documentação; nenhum código os emite, então não há como cancelar uma seleção. `EVENTS.FOCUS` e `EVENTS.BLUR` também nunca são emitidos.

**Evidência (confirmado por busca no código).**

**Sugestão:** ver D5.

**Compat:** decisão (D5).

**Resolvido:** decisão D5. `vs:selecting` e `vs:unselecting` são emitidos (DOM cancelável + emitter interno) em `DataAdapter.select()`/`unselect()`; `preventDefault()` cancela a ação sem disparar `vs:select`/`vs:unselect`/`vs:change`/`change`. `removeOption()` não é cancelável. Trocar a seleção em select simples não dispara `vs:unselecting` para o item anterior. Testes em [__tests__/documented-options.test.js](__tests__/documented-options.test.js).

#### 52. ✅ `vs:query` e `vs:results` são documentados como eventos DOM, mas só existem no emitter interno

Encontrado no lote 7. [API.md:655-680](API.md#L655-L680) e [README.md:658-664](README.md#L658-L664) mostram `element.addEventListener('vs:query', ...)` e `'vs:results'`. O código só chama `instance.emit(...)` para os dois ([DropdownAdapter.js](src/adapters/DropdownAdapter.js), [ResultsAdapter.js](src/adapters/ResultsAdapter.js)); nunca `trigger` no `<select>`.

**Evidência (leitura):** nenhum `trigger(..., EVENTS.QUERY` ou `EVENTS.RESULTS` em `src/`. Funcionam apenas via `instance.on(...)`.

**Sugestão:** ver D5 (disparar também no DOM, que é aditivo, ou corrigir a documentação).

**Compat:** decisão (D5).

**Resolvido:** decisão D5. A instância reencaminha `vs:query` e `vs:results` como eventos DOM no `<select>`. Testes em [__tests__/documented-options.test.js](__tests__/documented-options.test.js).

#### 53. ✅ A documentação manda importar o CSS por um caminho que o `exports` bloqueia

Encontrado ao escrever o teste do item 41. README (inglês e português) e `docs/*/index.html` e `getting-started.html` instruíam `import 'vanilla-smart-select/dist/vanilla-smart-select.min.css'`. O `exports` só expõe `./style.css` (a versão não minificada).

**Evidência (confirmado):** `import.meta.resolve('vanilla-smart-select/dist/vanilla-smart-select.min.css')` → `ERR_PACKAGE_PATH_NOT_EXPORTED`; `vanilla-smart-select/style.css` resolve. Bundlers que respeitam `exports` (webpack 5, Vite) falham do mesmo jeito.

**Compat:** patch (doc). Ver D7 para a parte do `package.json`.

**Resolvido (documentação):** commit `5535e38` (branch `fix/packaging-and-init`). Os seis pontos passaram a usar `vanilla-smart-select/style.css`. **Em aberto (D7):** quem já seguiu a instrução antiga continua com o import quebrado; acrescentar `"./dist/*": "./dist/*"` ao `exports` o faria funcionar (mudança aditiva) e exporia também o CSS minificado.

#### 45. ✅ Tamanho anunciado desatualizado

**Evidência (confirmado):** `dist/vanilla-smart-select.min.js` tem 17,7 KB gzip (66 KB minificado); o README anuncia ~15 KB. A tabela de diacríticos responde por boa parte.

**Sugestão:** atualizar o número ou avaliar `String.prototype.normalize('NFD')` no lugar da tabela.

**Medição após os lotes 5–7 e os itens 30, 34, 35, 42, 46, 48:** 70,4 KB minificado, 18,8 KB gzip. O número aparece em `README.md`, `README.pt-BR.md`, `docs/en/index.html`, `docs/pt/index.html` e `CLAUDE.md`. Não alterado: é a escolha de D8.

**Compat:** patch.

**Resolvido:** decisão D8, na branch `feat/packaging-and-docs`. Só o número anunciado mudou: READMEs, `docs/*/index.html` e CLAUDE.md passam a dizer ~76 KB min / ~20 KB gzip para o build de navegador com estilos (medido: 75.786 bytes / 20.180 gzip). A redução via `normalize('NFD')` ficou registrada em "Pendências para v2.0", porque encolheria o export público `diacritics`.

#### 54. ✅ API.md documentava métodos e opções que não existem

`setSelected(ids)`, `isDisabled()` (é propriedade booleana, não método), `getData()`, `setData(data)`, `addData(data)` e a opção `search` (o nome real é `searchable`) constavam no [API.md](API.md) e nunca existiram no código. A seção de i18n listava só `'en'` e `'pt'` e chaves de idioma inexistentes (`removeAllItems`, `search`).

**Evidência:** leitura; `grep` desses nomes em `src/` não encontra nada.

**Compat:** só documentação. Ninguém pode ter código funcionando com esses nomes (lançariam `TypeError`), então não foram criados aliases.

**Resolvido:** na branch `feat/packaging-and-docs`. API.md reescrito para a API real (`val()`, `select()`, `unselect()`, `data()`, `addOption()`, `removeOption()`, `refresh()`, `updateLanguage()`, propriedade `isDisabled`, opção `searchable`), com as seções novas de callbacks, opções do dropdown, eventos canceláveis e envio de formulário.

#### 55. ✅ `data(array)` não atualizava a lista de resultados

[VanillaSmartSelect.js](src/core/VanillaSmartSelect.js) `data(data)` trocava os dados no `DataAdapter` mas não re-renderizava a lista; ela continuava mostrando os itens antigos (o `addOption()` já chamava `resultsAdapter.update()`).

**Evidência:** confirmado em jsdom (teste vermelho antes da correção).

**Compat:** patch. A seleção atual é mantida, como antes.

**Resolvido:** na branch `feat/packaging-and-docs`. `data(array)` chama `resultsAdapter.update()` (fora do modo AJAX). Testes "item 55" em [__tests__/native-select-sync.test.js](__tests__/native-select-sync.test.js).

---

### 🔵 Menor

#### 46. ✅ Falha de init deixa resíduos

**Evidência (confirmado):** init em elemento que não é `<select>` lança, mas deixa `data-vs-initializing="true"` e `_vanillaSmartSelect` no elemento. Init em `<select>` fora do DOM lança `Cannot read properties of null (reading 'insertBefore')`.

**Sugestão:** validar a tag e o `parentNode` antes de tocar no elemento; mensagem de erro clara para select desanexado.

**Compat:** patch.

**Resolvido:** commit `430cc75` (branch `fix/packaging-and-init`). Tag, `parentNode` e opções são validados antes de tocar no elemento; opções inválidas num reinit não destroem mais a instância que estava funcionando. Regressão em [init-robustness.test.js](__tests__/init-robustness.test.js).

#### 47. ✅ Option `value=""` selecionada é tratada como seleção real

**Evidência (confirmado):** `<option value="">Choose...</option>` como primeira option + `placeholder` + `allowClear` → UI mostra "Choose..." com o × de limpar, sem a classe de placeholder; `getSelected()` devolve `{id: "", text: "Choose..."}`.

**Sugestão:** `loadInitialSelection` ignora itens que `_isPlaceholder` reconhece. Ligado à pergunta em aberto sobre `val("")`.

**Compat:** patch.

**Resolvido:** decisão D9. Uma option `value=""` selecionada não entra na seleção: `val()` e `getSelected()` devolvem `null`, sem ×. Em select simples sem a opção `placeholder`, o texto dessa option vira o placeholder. O `<select>` não é modificado. **Mudança visível para quem atualiza:** `val()` passa de `""` para `null` nesse caso (registrado em Changed no CHANGELOG).

#### 48. ✅ `once()` não pode ser removido com `off(evento, handler)`

[src/core/EventEmitter.js:36-43](src/core/EventEmitter.js#L36-L43) registra um wrapper; `off` com o handler original não o encontra. Se o handler lançar, o wrapper nunca é removido.

**Evidência (leitura).**

**Compat:** patch.

**Resolvido:** commit `430cc75` (branch `fix/packaging-and-init`). O wrapper guarda o handler original (`.listener`) e se remove antes de chamá-lo. Regressão em [init-robustness.test.js](__tests__/init-robustness.test.js).

#### 49. ✅ Pontos a verificar em navegador real

Sem reprodução, porque jsdom não calcula layout:

- [src/components/Dropdown.js:53-84](src/components/Dropdown.js#L53-L84): no contexto modal, o cálculo não soma o `scrollTop` do modal.
- [src/adapters/DropdownAdapter.js:74-94](src/adapters/DropdownAdapter.js#L74-L94): `<dialog>` nativo sem `role="dialog"` não é detectado; aberto com `showModal()`, o dropdown anexado ao `body` fica atrás da top layer.
- [src/managers/AccessibilityManager.js:150-152](src/managers/AccessibilityManager.js#L150-L152): ids `vs-result-N` não são únicos por instância. Com busca ativa não colidiu (o `close()` re-renderiza a lista); em `searchable: false` a lista não é re-renderizada e a colisão é possível.

**Resolvido:** branch `fix/remaining-review-items`, os três pontos.

- Scroll do modal: a posição soma `scrollTop`/`scrollLeft` e desconta a borda do pai. Conferido no Chromium (via Playwright) com um modal `position: fixed; overflow-y: auto` de borda 5px: o dropdown fica colado na seleção com o modal rolado, abrindo para baixo e para cima.
- `<dialog>` nativo: passa a ser detectado e recebe o dropdown. Conferido com `showModal()`: o dropdown aparece na top layer e recebe o clique (`elementFromPoint` devolve o item).
- Ids: `aria-activedescendant` usa o prefixo único da instância (`vs-xxxx-result-N` em vez de `vs-result-N`).

Limite conhecido, não alterado: se o pai (`dropdownParent`, `.modal`, `role="dialog"`) for `position: static`, o posicionamento absoluto é calculado contra outro ancestral e fica errado, como já ficava.

#### 50. ✅ A mensagem de erro de AJAX nunca fica visível

Encontrado ao escrever os testes do lote 4. Em falha, `AjaxAdapter` emite `AJAX_ERROR` (que insere `.vs-results__error` via [ResultsAdapter.showError](src/adapters/ResultsAdapter.js#L750-L787)) e em seguida resolve com `{results: []}`. O `.then` de [_updateWithAjax](src/adapters/ResultsAdapter.js#L290-L293) chama `results.update([])`, que esvazia o contêiner e apaga a mensagem recém-inserida.

**Evidência (confirmado):** transport que rejeita → o HTML final da lista é só `<div class="vs-results--no-results">No results found</div>`. O usuário vê "nenhum resultado" em vez de "não foi possível carregar".

**Sugestão:** em erro, não renderizar a lista vazia por cima da mensagem (o `AjaxAdapter` precisa sinalizar a falha em vez de devolver um resultado vazio indistinguível de sucesso). Tratar junto com o item 27.

**Compat:** patch.

**Resolvido:** commit `66722d7` (lote 7). `AjaxAdapter.query()` devolve `failed: true` em falha; `ResultsAdapter` mostra a mensagem de erro no lugar da lista (sem expirar, enquanto for o único conteúdo). Em falha de `loadMore` a mensagem continua expirando em 5 s. Regressão em [ajax-pagination.test.js](__tests__/ajax-pagination.test.js).

#### 51. ✅ `core.css` e `themes/default.css` não entram no build

Encontrado ao escrever os testes do lote 4. [src/styles/vanilla-smart-select.css](src/styles/vanilla-smart-select.css) é autocontido (sem `@import`) e é o único CSS que o Rollup processa. [src/styles/core.css](src/styles/core.css) e [src/styles/themes/default.css](src/styles/themes/default.css) não são referenciados por nada.

**Evidência (confirmado):** a regra `select[data-vs-initializing]` de [core.css:20](src/styles/core.css#L20) não existe em `dist/vanilla-smart-select.css`. O efeito prático é pequeno (o init já aplica `display: none` inline), mas são dois arquivos duplicados que podem divergir do CSS publicado.

**Sugestão:** fazer o entry importar os dois arquivos, ou removê-los. Conferir antes se as regras são idênticas às do entry.

**Compat:** patch.

**Resolvido:** branch `fix/remaining-review-items`. A comparação mostrou que não eram só duplicatas: o CSS publicado não tinha regra para coisas que a lib renderiza. Confirmado no Chromium com o build: a mensagem de erro de AJAX saía como texto cru, sem espaçamento; `vs-container--invalid` não mudava a borda; a seta ia para a esquerda quando não havia texto nem placeholder; a live region (`.vs-sr-only`) ficava no fluxo do layout. As regras foram levadas para o [vanilla-smart-select.css](src/styles/vanilla-smart-select.css) (erro, carregando, "carregando mais", linha de criar tag, estado inválido, `position: absolute` na live region, `margin-left: auto` na seta) e os dois arquivos foram removidos. Não levei: `select[data-vs-initializing]` (o init já esconde o select na mesma tarefa síncrona) e o posicionamento absoluto da seta do `core.css` (mudaria a posição dela para quem já usa). Teste em [stylesheet.test.js](__tests__/stylesheet.test.js).

---

### Plano de correção em lotes

**Estado (2026-12-28, fim da segunda etapa)**

Feito, em branches locais empilhadas a partir de `main` (nada enviado ao remoto, sem bump de versão, `dist/` não regenerado):

| Ordem | Branch | Itens |
|---|---|---|
| 1 | `test/characterization-suite` | lote 4 |
| 2 | `fix/disabled-and-keyboard-loop` | 25, 28, 29, 39 |
| 3 | `fix/search-debounce` | 26, 37 |
| 4 | `fix/ajax-pagination` | 27, 36, 50 |
| 5 | `fix/results-selection-state` | 30, 35 |
| 6 | `fix/a11y-accessible-name` | 34 |
| 7 | `fix/packaging-and-init` | 41, 42, 46, 48, 53 (doc), item 13 da 1ª rodada |
| 8 | `feat/native-select-sync` | 24, 31, 32, 38, 47 (D1–D4, D9), itens 8, 9 e 10 da 1ª rodada |
| 9 | `feat/external-sync` | 33 (D11) |
| 10 | `feat/documented-options` | 43, 44, 52 (D5) |
| 11 | `feat/packaging-and-docs` | 40 (D10), 45 (D8), 53 no `package.json` (D7), 54, 55 |
| 12 | `fix/remaining-review-items` | 49, 51, itens 6, 11 e 12 da 1ª rodada |

Cada branch contém as anteriores; `feat/packaging-and-docs` tem tudo. Suíte: 400 testes (eram 26).

**Atualização (2026-12-29):** a branch 12 fecha o que estava aberto; `fix/remaining-review-items` passa a conter tudo. Suíte: 428 testes. Não resta item aberto das duas rodadas além das "Pendências para v2.0".

**Infraestrutura (2026-12-29, branch `chore/ci-types-browser-tests`, em cima da 12):**

- CI em [.github/workflows/ci.yml](.github/workflows/ci.yml): lint, build e Jest em Node 18/20/22; verificação dos tipos; testes de navegador. Roda em push para `main` e em todo PR. Ainda não rodou no GitHub (a branch não foi enviada).
- Tipos em [types/index.d.ts](types/index.d.ts), escritos à mão e publicados. `npm run test:types` compila [types/test.ts](types/test.ts); [types-sync.test.js](__tests__/types-sync.test.js) falha se métodos, opções, eventos, teclas ou chaves de idioma divergirem do código.
- Testes de navegador em [e2e/](e2e/) (Playwright): 10 cenários de posicionamento, foco/teclado e formulário, em Chromium, Firefox e WebKit, contra o `dist/`.
- Novos `devDependencies`: `typescript` e `@playwright/test`. Nenhuma dependência de runtime.

**Release 1.1.0 preparado (2026-12-29, mesma branch):** `npm run release:version -- 1.1.0` ([scripts/release-version.js](scripts/release-version.js)) atualizou versão, 49 referências em 37 arquivos, CHANGELOG, `dist/` e as cópias em `docs/`; commit `chore: release 1.1.0`. Falta, por conta do mantenedor: PR/merge na `main`, tag `v1.1.0`, `npm publish` e push.

**Mudanças de comportamento visíveis para quem atualiza** (todas no CHANGELOG, em "Changed"):

1. `val()` devolve `null`, e não `""`, quando a option selecionada é `value=""` (item 47). O texto dessa option continua aparecendo, como placeholder.
2. `clear()` passa a emitir `vs:change` (item 31).
3. A lista segue a ordem do HTML quando há options soltas misturadas com optgroups (item 9 da 1ª rodada).
4. O `<select>` pode ganhar `<option data-vs-generated>`: uma por item selecionado sem `<option>`, e uma vazia quando um select simples sem option vazia é limpo (itens 24 e 31).
5. `selected: true` em `data` passa a selecionar o item (item 24).
6. `multiple: true` em `<select>` simples define o atributo `multiple` no elemento (item 38).

**Regras para não quebrar o que funciona**

1. Um lote por branch e PR; nunca dois lotes no mesmo PR.
2. Todo item começa por um teste que falha reproduzindo o bug; só depois a correção.
3. Antes de abrir o PR: `npm test`, `npm run lint` e `npm run build` limpos.
4. Nenhum lote altera nome de evento, classe CSS, data attribute ou export existente. O que exigir isso vai para "Pendências para v2.0".
5. Itens que dependem de layout ou foco real são conferidos à mão nas páginas de `examples/`.
6. Cada lote acrescenta sua entrada no `CHANGELOG.md` e marca os itens com ✅ aqui.

| Lote | Conteúdo | Itens | Release |
|---|---|---|---|
| 4 ✅ | Rede de segurança: testes de caracterização do que funciona hoje e um teste que carrega os builds de `dist/`. Nenhuma mudança em `src/`. Ver "Lote 4" abaixo. | — | — |
| 5 ✅ | Críticos isolados (branch `fix/disabled-and-keyboard-loop`) | 25, 28, 29, 39 | 1.0.7 |
| 6 ✅ | Busca (branch `fix/search-debounce`) | 26, 37 | 1.0.7 |
| 7 ✅ | AJAX (branch `fix/ajax-pagination`) | 27, 36, 50 (+ item 8 da 1ª rodada) | 1.0.7 |
| 8 | Sincronização do `<select>` nativo | 24, 30, 31, 32, 38, 47 (+ itens 9 e 10 da 1ª rodada) | 1.1.0 |
| 9 | Sincronização externa e acessibilidade | 33, 34, 35 | 1.1.0 |
| 10 | Empacotamento e documentação | 40–45, 51, 52 | 1.1.0 |
| 11 | Menores e verificação em navegador | 46, 48, 49 (+ itens 6, 11, 12, 13 da 1ª rodada) | 1.1.x |

O lote 4 vem primeiro porque hoje só existem 26 testes de regressão pontual: sem ele não há como saber se uma correção quebrou um fluxo que funcionava. O lote 8 é o maior e o único que muda o DOM visível ao integrador; por isso fica depois dos lotes de correção pura e depende de D1–D4.

**Lote 4 — rede de segurança (branch `test/characterization-suite`)**

151 testes novos (de 26 para 177), todos passando sobre o `src/` inalterado:

| Arquivo | Cobre |
|---|---|
| [characterization-single.test.js](__tests__/characterization-single.test.js) | Select simples: render, seleção inicial, abrir/fechar com mouse, seleção por clique e por API, placeholder, limpar |
| [characterization-multiple.test.js](__tests__/characterization-multiple.test.js) | Select múltiplo: choices, remoção pelo ×, `unselect`, `val([...])`, `maximumSelectionLength` |
| [characterization-events.test.js](__tests__/characterization-events.test.js) | Nomes, ordem, payload e cancelamento dos eventos; `on`/`off`/`once`; callbacks |
| [characterization-search.test.js](__tests__/characterization-search.test.js) | Estratégias de busca, diacríticos, grupos, matcher customizado, mensagens, debounce |
| [characterization-keyboard.test.js](__tests__/characterization-keyboard.test.js) | Teclado com busca: setas, wrap, itens desabilitados, Home/End, Enter, Esc, foco e ARIA |
| [characterization-lifecycle.test.js](__tests__/characterization-lifecycle.test.js) | Init, destroy, reinit, enable/disable, validação HTML5, i18n, posição do dropdown (body/modal) |
| [characterization-data.test.js](__tests__/characterization-data.test.js) | Opção `data`, grupos, `addOption`/`removeOption`, templates, tags na lista |
| [characterization-ajax.test.js](__tests__/characterization-ajax.test.js) | Ciclo da requisição, `data`/`processResults`, busca, abort, erro, cache, `loadMore`, transport padrão (fetch) |
| [dist-builds.test.js](__tests__/dist-builds.test.js) | Entry points do `package.json`, exports dos builds CJS/ESM, global do UMD, classes no CSS |

Como usar nos próximos lotes:

- Os testes passam só pela API pública e pelo DOM renderizado ([helpers.js](__tests__/helpers.js)), então refatorações internas não os quebram. A única exceção é `instance.resultsAdapter.loadMore()`, que não tem equivalente público.
- Comportamentos que são bugs registrados aqui **não** foram fixados; o cabeçalho de cada arquivo lista o que ficou de fora e por quê. Se uma correção fizer um desses testes falhar, é regressão, não mudança esperada.
- `dist-builds.test.js` testa o último build commitado, não o `src/`. Rodar `npm run build` antes quando a mudança precisar aparecer ali.

**Decisões tomadas (2026-12-29)**

O usuário aprovou as recomendações abaixo com uma condição que prevalece sobre todas: **não quebrar nada que funcione para quem atualizar a biblioteca**. Onde a recomendação original conflitava com essa condição, ela foi ajustada (marcado como "ajustado").

| Decisão | Escolha |
|---|---|
| D1 | A, ajustado: a lib cria `<option>` no `<select>` apenas para os itens **selecionados** que não têm option (em `data`, AJAX e tags). Criar para todos os itens de `data` faria um select simples enviar o primeiro item sem o usuário ter escolhido nada. |
| D2 | A: `clear()` emite `vs:change` quando havia seleção. |
| D3 | A, ajustado: a option vazia é criada só quando um select simples fica sem seleção e não tem option vazia, e removida quando volta a ter seleção e no `destroy()`. Nada é inserido no init. |
| D4 | A: `multiple: true` define `element.multiple = true`; o `destroy()` restaura. |
| D5 | Implementar `onChange`/`onSelect`/`onUnselect`, `vs:query`/`vs:results` como eventos DOM, `vs:selecting`/`vs:unselecting`, `dropdownCssClass` e `dropdownParent`; documentar `onInit`; retirar `dropdownAutoWidth` e `debug` da documentação (continuam em `defaults.js`). |
| D6 | Tudo é entregue em branches empilhadas; a divisão em releases fica para o momento de publicar. |
| D7 | A: `"./dist/*": "./dist/*"` no `exports`. |
| D8 | A, ajustado: só atualizar o tamanho anunciado. Trocar a tabela de diacríticos por `normalize('NFD')` exigiria encolher o export público `diacritics`; registrado em "Pendências para v2.0". |
| D9 | B: option `value=""` selecionada deixa de contar como seleção; sem a opção `placeholder`, o texto dela é usado como placeholder (só em select simples). |
| D10 | A + C: named exports também como propriedades estáticas da classe; `language` aceita o código do idioma como string. |
| D11 | A + B + C: método público `refresh()`; a lib reage a `reset` do formulário e ao `change` nativo que não foi disparado por ela. |

**Decisões pendentes (texto original, mantido para referência)**

- **D1 (itens 24, 32):** a lib passa a criar `<option>` no `<select>` para itens de `data`, AJAX e tags? É o que resolve o envio do formulário, mas muda o DOM que o integrador enxerga.
- **D2 (item 31):** `clear()` passa a emitir `vs:change`? Listeners existentes passam a ser chamados em mais um caso.
- **D3 (item 31):** em select simples sem option vazia, `clear()` deve inserir uma option vazia, ou recusar a limpeza?
- **D4 (item 38):** `multiple: true` em `<select>` simples deve definir `element.multiple = true`, ou só avisar com `console.warn`?
- **D5 (itens 43, 44, 52):** para cada opção e evento não implementado, implementar ou retirar da documentação? Retirar de `defaults.js` ou de `constants/events.js` é breaking.
- **D6:** confirmar as releases da tabela (1.0.7 para os lotes 5–7, 1.1.0 para 8–10).
- **D7 (item 53):** acrescentar `"./dist/*": "./dist/*"` ao `exports` do `package.json`, para o import antigo do CSS voltar a funcionar?
- **D8 (item 45):** atualizar o tamanho anunciado para ~70 KB / ~19 KB gzip, ou reduzir o bundle (trocar a tabela de diacríticos por `normalize('NFD')`) para manter os ~15 KB?
- **D9 (item 47):** uma option `value=""` selecionada deve deixar de contar como seleção? Hoje o texto dela aparece como se fosse o valor escolhido; quem usa essa option como placeholder passaria a ver o `placeholder` da lib (vazio, se não configurado), e `val()` passaria de `""` para `null`.
- **D10 (item 40):** os named exports do build UMD devem ficar pendurados na classe global (`VanillaSmartSelect.getLanguage`, `.EVENTS`, ...)? Nenhuma página da documentação mostra hoje como obtê-los via `<script>`.
- **D11 (item 33):** nome e alcance do método público para reler o `<select>` (`refresh()`), e se a lib deve reagir sozinha a `form.reset()` e ao `change` nativo.

---

## Pendências para v2.0 (breaking changes registradas)

- **Tabela de diacríticos → `String.prototype.normalize('NFD')`** (item 45, decisão D8). Reduziria o bundle em alguns KB, mas o objeto `diacritics` é export público e encolheria.
- **Remover `dropdownAutoWidth` e `debug` de `DEFAULTS`** (item 43, decisão D5). Nunca foram implementados; saíram da documentação na 1.x, mas continuam no bag `DEFAULTS` porque removê-los muda um export público.
- **`escapeMarkup` default → escape real** (item 7). Em v1.x manteremos identidade por compatibilidade; v2.0 troca o default para uma função que escapa `& < > " '`, atualiza README/API.md e remove o comentário "developers are responsible for sanitizing" do código. Bump major obrigatório.
