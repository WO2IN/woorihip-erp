'use client'

import { PhotoSlot, type EquipmentPhoto } from '@/components/equipment/photo-slot'

const OVERVIEW_LABEL = '전체 전경'
const PART_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/** 편집 중에 점검표 위에 펼쳐지는 설비 사진 교체·추가 칸 */
export function DailyPhotoEditPanel({ equipmentId, photos }: { equipmentId: number; photos: EquipmentPhoto[] }) {
  const photoFor = (label: string) => photos.find((photo) => photo.label === label)

  return (
    <div className="no-print flex flex-col gap-2 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-3">
      <p className="text-sm font-semibold">설비 사진 <span className="font-normal text-muted-foreground">· 칸을 눌러 사진을 추가하거나 바꿉니다. 변경은 바로 저장됩니다.</span></p>
      <div className="flex gap-2 overflow-x-auto">
        <div className="w-60 shrink-0">
          <PhotoSlot equipmentId={equipmentId} label={OVERVIEW_LABEL} photo={photoFor(OVERVIEW_LABEL)} size="compact" />
        </div>
        {PART_LABELS.map((label) => (
          <div key={label} className="w-40 shrink-0">
            <PhotoSlot equipmentId={equipmentId} label={label} photo={photoFor(label)} size="compact" />
          </div>
        ))}
      </div>
    </div>
  )
}
