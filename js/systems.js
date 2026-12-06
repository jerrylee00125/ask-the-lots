export const DEFAULT_SYSTEM_ID = 'jiazi-60';

const jiaziBranches = ['甲子','甲寅','甲辰','甲午','甲申','甲戌','乙丑','乙卯','乙巳','乙未','乙酉','乙亥',
  '丙子','丙寅','丙辰','丙午','丙申','丙戌','丁丑','丁卯','丁巳','丁未','丁酉','丁亥',
  '戊子','戊寅','戊辰','戊午','戊申','戊戌','己丑','己卯','己巳','己未','己酉','己亥',
  '庚子','庚寅','庚辰','庚午','庚申','庚戌','辛丑','辛卯','辛巳','辛未','辛酉','辛亥',
  '壬子','壬寅','壬辰','壬午','壬申','壬戌','癸丑','癸卯','癸巳','癸未','癸酉','癸亥'];

export const SYSTEM_DEFINITIONS = Object.freeze([
  Object.freeze({id:'jiazi-60', name:'六十甲子籤', editionId:'donghai', editionName:'東海龍門天聖宮版', sourceLabel:'東海龍門天聖宮', status:'ready',
    lotIds:Object.freeze(Array.from({length:60},(_,i)=>i+1)), branches:Object.freeze(jiaziBranches), lineCount:4, lineLength:7}),
  Object.freeze({id:'guanyin-100', name:'觀音百籤', editionId:'longcheng', editionName:'五甲龍成宮版', sourceLabel:'五甲龍成宮', status:'ready',
    lotIds:Object.freeze(Array.from({length:100},(_,i)=>i+1)), lineCount:4}),
  Object.freeze({id:'guandi-100', name:'關帝百籤（雷雨師百籤）', status:'preparing'}),
  Object.freeze({id:'yuelao', name:'月老籤', status:'preparing'}),
]);

export function systemDefinition(id = DEFAULT_SYSTEM_ID) {
  const definition = SYSTEM_DEFINITIONS.find(item=>item.id === id);
  if (!definition) throw new RangeError('籤詩系統不存在');
  return definition;
}

export function availableSystem(id = DEFAULT_SYSTEM_ID) {
  const definition = systemDefinition(id);
  if (definition.status !== 'ready') throw new RangeError('這套籤詩尚在準備中');
  return definition;
}

export function validSourceUrl(url, definition) {
  try {
    const source = new URL(url);
    if (source.username || source.password) return false;
    if (definition.id === 'jiazi-60') return source.origin === 'https://donghaimazu.com' && source.pathname.startsWith('/post/fortune-sticks/');
    return definition.id === 'guanyin-100' && source.origin === 'https://www.longcheng.org.tw' && source.pathname === '/' && source.searchParams.get('act') === 'jieqianyuandi' && source.searchParams.get('cmd') === 'detail' && /^\d+$/.test(source.searchParams.get('ad_id') || '');
  } catch { return false; }
}
