/** 3층 유해화학물질 보관소 배치 (현장 배치도 2026-12): 구역 번호별 물질 */
export type HazardStock = { no: string; name: string; state: string; area: string; stack: string; amount: string }

const rows = `
1|황산 95%|액체|1.45|3단|360kg (36kg × 10ea) 사각
2|염산 35%|액체|1.0|2단|472kg (23.6kg × 20ea) 사각
3|수산화나트륨 98%|고체|1.29|1단|25kg (25kg × 1ea) 사각
4|수산화나트륨 50% (METEX PS KELCO)|액체|0.37|2단|50kg (25kg × 2ea) 사각
5|수산화나트륨 20% (AI-1230)|고체|0.37|3단|300kg (25kg × 15ea) 사각
6|수산화나트륨 10%, 황산니켈 2% (BONDAL)|액체|1.25|2단|464kg (23.2kg × 20ea) 사각
7|황산니켈 100%|고체|1.08|3단|400kg (20kg × 20ea) 사각
8|암모니아수 11% (TP 600)|액체|1.25|1단|1.1kg (1.1kg × 1ea) 사각
9|메탄술폰산 75% (MS-ACID)|액체|1.0|3단|81kg (16.2kg × 5ea) 사각
10|메탄술폰산 9.78% (MS-TIN)|액체|1.0|3단|154kg (30.8kg × 5ea) 사각
11|시안화제일구리 100%|고체|0.37|1단|15kg (15kg × 1ea) 원형
12|시안화칼륨 98%|고체|0.5|1단|50kg (50kg × 1ea) 원형
13|골드시안화칼륨 100%|고체|1.29|3단|1kg (100g × 10ea) 원형
14|시안화나트륨 98%|고체|0.37|2단|100kg (25kg × 2ea) 사각
15|질산 68%|액체|1.0|1단|140kg (28kg × 5ea) 사각
16|황산제일주석 100%|고체|1.29|1단|20kg (20kg × 1ea) 원형
17|1,2-디클로로프로판 80% (ALE-100)|액체|0.91|1단|- (세척공정 가동 시 주문해 바로 사용, 보관하지 않음)
18|플루오르화암모늄 37% (CU-Act)|액체|1.0|3단|400L (20L × 20ea) 사각
19|시안화은 100%|액체|1.0|3단|1kg (1kg × 10ea) 사각
20|황산니켈 15% (Entech 909 Make-Up)|액체|1.0|2단|80kg (20L × 4ea) 사각
21|황산니켈 50% (Entech MP-909A)|액체|1.0|2단|20L (20L × 2ea) 사각
22|설파민산니켈|액체|1.0|3단|25kg (25kg × 20ea) 사각
23|염화니켈|고체|1.0|3단|10kg (10kg × 20ea) 사각
24|붕산|고체|1.0|3단|25kg (25kg × 15ea) 사각
25|붕소산사나트륨 (Metex minco)|고체|1.0|3단|25kg (25kg × 5ea) 사각
`

export const HAZARD_STOCK: HazardStock[] = rows.trim().split('\n').map((row) => {
  const [no, name, state, area, stack, amount] = row.split('|')
  return { no, name, state, area, stack, amount }
})

/** 배치도 그림(px)의 자리: [번호, 왼쪽, 위, 오른쪽, 아래]. 보관소 테두리는 (78,123)~(591,489) */
const SPOTS: [string, number, number, number, number][] = [
  ['4', 133, 125, 169, 173], ['11', 172, 125, 208, 173], ['5', 212, 125, 248, 173], ['11', 252, 125, 288, 173], ['12', 292, 125, 340, 173],
  ['25', 80, 209, 129, 239], ['23', 80, 243, 129, 273], ['14', 80, 277, 129, 310], ['16', 80, 314, 129, 344],
  ['7', 80, 369, 127, 399], ['3', 80, 411, 127, 442], ['24', 80, 453, 127, 486], ['13', 134, 369, 181, 399], ['19', 134, 411, 181, 442], ['12', 142, 453, 189, 486],
  ['17', 262, 438, 353, 486],
  ['18', 365, 151, 427, 219], ['15', 430, 151, 470, 219], ['2', 494, 164, 563, 204],
  ['6', 506, 236, 567, 269], ['8', 506, 272, 536, 303], ['22', 538, 272, 567, 303], ['9', 506, 317, 567, 343], ['10', 506, 352, 567, 385],
  ['1', 499, 406, 523, 468], ['20', 540, 403, 572, 434], ['21', 540, 438, 572, 469],
]
/** 점선으로 표시된 방유 구역 (위쪽 · 오른쪽) */
const TRENCHES: [number, number, number, number][] = [[355, 139, 580, 232], [490, 232, 584, 484]]

/** 보관소 방(x, y, w, h) 안에 놓을 구역들. 번호가 있는 구역을 누르면 물질 정보가 뜬다 */
export function hazardItems(x: number, y: number, w: number, h: number) {
  const tenth = (value: number) => Math.round(value * 10) / 10
  const box = ([left, top, right, bottom]: [number, number, number, number]) => ({ x: tenth(x + ((left - 78) / 513) * w), y: tenth(y + ((top - 123) / 366) * h), w: tenth(((right - left) / 513) * w), h: tenth(((bottom - top) / 366) * h) })
  return [
    ...TRENCHES.map((trench) => ({ type: 'zone' as const, name: '', ...box(trench) })),
    ...SPOTS.map(([no, ...rect]) => {
      const stock = HAZARD_STOCK.find((row) => row.no === no)!
      return { type: 'zone' as const, name: stock.name, tag: no, spec: stock.amount, note: `${stock.state} · ${stock.area}㎡ · ${stock.stack} 적재`, ...box(rect) }
    }),
  ]
}
