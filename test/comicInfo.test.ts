import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comicSeriesIndex, comicTitle, parseComicInfo } from '../src/data/books/comicInfo';

// forma de um ComicInfo.xml do ComicRack/Komga
const XML = `<?xml version="1.0" encoding="utf-8"?>
<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Title>O Retorno &amp; a Queda</Title>
  <Series>Turma da Mônica Jovem</Series>
  <Number>12</Number>
  <Volume>2</Volume>
  <Summary><![CDATA[Uma aventura <b>especial</b>.]]></Summary>
  <Writer>Mauricio de Sousa, Equipe MSP</Writer>
  <Penciller>Fulano</Penciller>
  <Publisher>Panini</Publisher>
  <Genre>Aventura, Humor</Genre>
  <Tags>teen; brasil, mangá</Tags>
  <LanguageISO>pt</LanguageISO>
  <Manga>No</Manga>
  <Pages>
    <Page Image="0" Type="FrontCover" ImageWidth="1000" ImageHeight="1500" />
    <Page Image="1" />
    <Page Image="7" DoublePage="True" ImageWidth="2000" ImageHeight="1500" />
    <Page Image="9" Type="Story" DoublePage="false"></Page>
  </Pages>
</ComicInfo>`;

test('lê série, número, autores, sinopse, editora, gênero, tags e idioma', () => {
  const c = parseComicInfo(XML)!;
  assert.equal(c.title, 'O Retorno & a Queda');
  assert.equal(c.series, 'Turma da Mônica Jovem');
  assert.equal(c.number, '12');
  assert.equal(c.volume, 2);
  assert.equal(c.summary, 'Uma aventura <b>especial</b>.');
  assert.equal(c.writer, 'Mauricio de Sousa, Equipe MSP');
  assert.equal(c.artist, 'Fulano');
  assert.equal(c.publisher, 'Panini');
  assert.equal(c.genre, 'Aventura');
  assert.deepEqual(c.tags, ['teen', 'brasil', 'mangá']);
  assert.equal(c.language, 'pt');
  assert.equal(c.rtl, undefined);
  assert.equal(c.manga, undefined);
});

test('capa e páginas duplas', () => {
  const c = parseComicInfo(XML)!;
  assert.equal(c.coverIndex, 0);
  assert.deepEqual(c.doublePages, [7]);
  const other = parseComicInfo('<ComicInfo><Pages><Page Image="0" Type="InnerCover"/><Page Image="2" Type="FrontCover"/></Pages></ComicInfo>')!;
  assert.equal(other.coverIndex, 2);
});

test('mangá: direita para a esquerda só com YesAndRightToLeft', () => {
  assert.equal(parseComicInfo('<ComicInfo><Manga>YesAndRightToLeft</Manga></ComicInfo>')!.rtl, true);
  const yes = parseComicInfo('<ComicInfo><Manga>Yes</Manga></ComicInfo>')!;
  assert.equal(yes.manga, true);
  assert.equal(yes.rtl, undefined);
});

test('título para a estante', () => {
  assert.equal(comicTitle(parseComicInfo(XML)!), 'Turma da Mônica Jovem #12: O Retorno & a Queda');
  assert.equal(comicTitle(parseComicInfo('<ComicInfo><Series>Saga</Series><Number>3</Number></ComicInfo>')!), 'Saga #3');
  assert.equal(comicTitle(parseComicInfo('<ComicInfo><Title>Saga Vol. 1</Title><Series>Saga</Series><Number>1</Number></ComicInfo>')!), 'Saga Vol. 1');
  assert.equal(comicTitle(parseComicInfo('<ComicInfo><Title>Avulso</Title></ComicInfo>')!), 'Avulso');
  assert.equal(comicTitle(parseComicInfo('<ComicInfo></ComicInfo>')!), undefined);
});

test('posição na série: número (inclusive fracionário), senão volume', () => {
  assert.equal(comicSeriesIndex(parseComicInfo('<ComicInfo><Number>12.5</Number></ComicInfo>')!), 12.5);
  assert.equal(comicSeriesIndex(parseComicInfo('<ComicInfo><Number>abc</Number><Volume>3</Volume></ComicInfo>')!), 3);
  assert.equal(comicSeriesIndex(parseComicInfo('<ComicInfo></ComicInfo>')!), undefined);
});

test('o que não é ComicInfo devolve null', () => {
  assert.equal(parseComicInfo('<html></html>'), null);
  assert.equal(parseComicInfo(''), null);
});
