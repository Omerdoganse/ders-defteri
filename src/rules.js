// Ekranların ortak kuralları. React içermez, testler de doğrudan kullanır.
export function stageOf(level){
  const text=level.toLocaleLowerCase('tr-TR').replaceAll('ı','i');
  if(/lise|yks|tyt|ayt|mezun/.test(text))return 'high';
  if(/ilkokul/.test(text))return 'primary';
  if(/ortaokul|lgs/.test(text))return 'middle';
  const grade=Number(text.match(/\d+/)?.[0]);
  return grade<=4?'primary':grade>=9?'high':'middle';
}
