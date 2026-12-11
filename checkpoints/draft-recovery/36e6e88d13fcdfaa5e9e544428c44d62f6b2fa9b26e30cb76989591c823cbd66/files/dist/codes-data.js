'use strict';
// Codes typed into the device: Lab codes from Tama Lab Stickers, and shop codes.
//
// LAB_CODES. One row per sticker: [character id, code].
// Source: Tamagotchi Center's Lab sticker list (SOURCES.labCodes), read three times on December 5, 2026.
// Eleven also match a second published list. This guide has not tried them on a device.
// The codes use digits and capital letters, and never the letters I or O.
// The page takes each character's fields and planets from the guide's own growth charts. They match the
// sticker list for every character but one: the list leaves the Forest off Kuchipatchi.
// The list writes "Potsunentchi" for 0Y1G7G66 beside the Tropics picture and the place Tropics,
// so the row here is tropical-potsunentchi (Tropical Potsunentchi), not the Land adult.
//
// SHOP_CODES. One row per code: [code, item name, price in Gotchi Points, type, { neon, also, note, img }].
// Types are the keys of CODE_TYPES. Item names are the device's capitals written in title case.
// neon: Tamagotchi Center files the item under Neon Planets. also: a second type the same code unlocks.
// note: one short line under the code.
// img: a picture in art/shop/, without ".png". Without one, the card shows its type's icon.
// The list is empty on purpose: Bandai's news posts ask players not to share shop codes,
// so the owner decides whether to list them. HANDOFF.md has the details.
// The Shop tab, its filters and its search results appear on their own once this list has rows.
// tools/check-codes.mjs checks the shape of both lists.

// [heading on the page, what one item is called (search uses it), icon]
const CODE_TYPES = {
  food: ['Food', 'Food', 'food'],
  snack: ['Snacks', 'Snack', 'cone'],
  hat: ['Planet hats', 'Planet hat', 'hat'],
  glasses: ['Planet glasses', 'Planet glasses', 'glasses'],
  accessory: ['Planet accessories', 'Planet accessory', 'ribbon'],
  bigtoy: ['Large outside toys', 'Large outside toy', 'slide'],
  toy: ['Small outside toys', 'Small outside toy', 'ball'],
};
// The filter buttons on the Shop tab: [label, types].
const CODE_FILTERS = {
  all: ['All', Object.keys(CODE_TYPES)],
  food: ['Food', ['food']],
  snack: ['Snacks', ['snack']],
  deco: ['Deco', ['hat', 'glasses', 'accessory']],
  toy: ['Toys', ['bigtoy', 'toy']],
};

const SHOP_CODES = [];

const LAB_CODES = [
  ['axolopatchi', 'LW5JHHDB'],
  ['cosmitchi', 'CCU056KH'],
  ['furawatchi', '1EWR12VQ'],
  ['ginjirotchi', 'HCF8K432'],
  ['horhotchi', 'Y536U3WA'],
  ['hoshimortchi', '52GSVBYQ'],
  ['icy-irukatchi', 'TF8C4XG3'],
  ['irukatchi', 'XKGDC0FX'],
  ['kachitchi', 'T97YQ3U5'],
  ['kanokotchi', '4Y8ECKXP'],
  ['kawazutchi', '8E6XEDXR'],
  ['kuchipatchi', 'C1X9FUKR'],
  ['kuromametchi', '6LWVAJQF'],
  ['lessapantchi', '9EBAMVF8'],
  ['lovelitchi', 'XGNEM8PH'],
  ['madillotchi', '3MTWNK6X'],
  ['mamerobotchi', 'R15YCM3B'],
  ['mametchi', 'K04B787H'],
  ['melodytchi', 'R3TKW5H5'],
  ['memetchi', 'YDVCYU37'],
  ['meowtchi', '4RG89EWK'],
  ['mimitchi', 'L5B4RUHL'],
  ['mongatchi', '4S4GL6QN'],
  ['moosetchi', '4NEYYB0B'],
  ['nagarebotchi', 'XT4EM76L'],
  ['nerinetchi', 'PA9E4NAQ'],
  ['okojotchi', 'V5A0EP28'],
  ['parorotchi', 'WN9Q7X85'],
  ['pochipotchi', 'N1KAK9WM'],
  ['pochitchi', '487V6CAU'],
  ['poizutchi', '2WBRUA3H'],
  ['tropical-potsunentchi', '0Y1G7G66'],
  ['rakkotchi', '1HUNV49V'],
  ['shiitaketchi', 'E1F79X8P'],
  ['tigaotchi', '35LPY0WX'],
  ['tokipatchi', '02UXR90S'],
  ['tropical-meowtchi', '4AEX49V8'],
  ['ukiukitchi', 'K0T76S7W'],
  ['yashikitchi', 'KT31XBG1'],
];
