# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
---

# 프로젝트 규칙

## 목록 선택 UI는 두 가지만 쓴다

목록에서 값을 고르는 화면은 아래 둘 중 용도에 맞는 것만 쓴다.

| 상황 | 컴포넌트 | 위치 |
|---|---|---|
| 원하는 값이 목록에 없어 새로 추가할 일이 계속 생김 (업체·품목처럼 늘어나는 값) | `SearchableCombobox` | `components/ui/searchable-combobox.tsx` |
| 목록에 있는 것 중에서만 딱 고름 (층·단위처럼 고정된 값, 조회·필터) | `FilterSelect` | `components/shared/list-filters.tsx` |

- **브라우저 기본 목록은 쓰지 않는다.** `<select>`, `<option>`, `<datalist>`(`input list=`)은 어디에도 새로 쓰지 않는다. 사용자가 모양을 싫어한다.
- shadcn `Select`(`components/ui/select`), `MultiSelect`, `DropdownMenu`로 값을 고르는 목록도 새로 만들지 않는다. 직접 만든 팝오버 목록도 마찬가지다.
- 선택지가 코드에 고정된 값(단위, 유형, 주기 등)도 `FilterSelect`를 쓴다. 작은 입력칸에는 `compact` 옵션(제목·"전체"·검색·개수 없이 선택지만), 선택지가 많으면 `search` 옵션을 같이 쓴다.
- 표 칸·항목 편집줄 안의 작은 선택칸은 `components/shared/cell-select.tsx`의 `CellSelect`를 쓴다 (안에서 `FilterSelect` 사용).
- 예외: Yes/No 큰 버튼, 선택지 몇 개를 눌러 바로 입력하는 버튼 묶음(`Choices` 등)은 목록이 아니라서 그대로 둔다.
- 이미 있는 다른 방식의 목록은 요청이 있을 때 화면별로 바꾼다. 한꺼번에 일괄 교체하지 않는다.
