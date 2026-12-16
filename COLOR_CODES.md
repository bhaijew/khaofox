# Zeelema — Color Codes & Design Tokens

**Theme Name:** Zeelema Signature Rose-Red + Warm Gold  
**Primary Font:** `Plus Jakarta Sans` (Google Fonts via `next/font/google` in `src/app/layout.tsx`)

---

## 1. Brand Colors

| Role | Name | Hex Code | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Brand** | Signature Rose-Red | `#E11D48` | Logo badge, primary buttons, active tabs, price highlights, custom scrollbar |
| **Primary Hover** | Deep Rose-Red | `#BE123C` | Button hover states, scrollbar hover |
| **Secondary Accent** | Warm Gold | `#F59E0B` | Gradient highlights, royal desi accent, star/sponsor accents |
| **Gold Text / Border** | Amber Dark | `#B45309` | Hero badge text, rating pill text |

---

## 2. Surface & Background Colors

| Role | Hex Code / Class | Usage |
| :--- | :--- | :--- |
| **Page Background** | `#FFFFFF` (`bg-white`) | Main landing page, restaurant page, header, footer |
| **Dashboard Background** | `#FAFAFA` (`bg-zinc-50`) | Partner & Super Admin dashboard canvas |
| **Image Studio Surface** | `#F7F7F7` | Food category thumbnails & restaurant logo container |
| **Hero Gradient** | `from-[#FFF5F5] via-[#FFFDF7] to-[#FEF3C7]/45` | Compact hero section background |
| **Auth Modal Banner** | `from-[#E11D48] to-[#F59E0B]` | Customer Login / Sign Up popup header |
| **Deals Card (Dark)** | `#2B2B30` | Restaurant "Available deals" card |

---

## 3. Typography & Borders

| Role | Hex Code / Class | Usage |
| :--- | :--- | :--- |
| **Primary Text** | `#171717` / `text-zinc-900` | Headings, restaurant names, prices |
| **Secondary Text** | `text-zinc-600` / `text-zinc-500` | Subtitles, delivery time, descriptions |
| **Muted / Footer** | `text-zinc-400` | Placeholders, copyright line |
| **Card Border** | `border-zinc-200` | Cards, inputs, dropdowns |
| **Gold Accent Border** | `border-amber-200` | Hero highlights card, customer badge |

---

## 4. Status & Feedback Badges

| Status | Background | Text Color | Usage |
| :--- | :--- | :--- | :--- |
| **Approved / Delivered / Rating** | `bg-emerald-50` / `bg-emerald-100` | `text-emerald-700` / `text-emerald-800` | Approved restaurants, ratings, delivered orders |
| **Pending** | `bg-amber-100` | `text-amber-800` | Pending restaurant approval, pending orders |
| **Preparing** | `bg-purple-100` | `text-purple-800` | Order status `preparing` |
| **Accepted** | `bg-blue-100` | `text-blue-800` | Order status `accepted` |
| **Out for Delivery** | `bg-indigo-100` | `text-indigo-800` | Order status `out_for_delivery` |
| **Error / Alert** | `bg-rose-50` | `text-rose-700` | Form validation & API errors |

---

## 5. Custom Scrollbar (`src/app/globals.css`)

- **Track:** `#f4f4f5`
- **Thumb:** `#e11d48` (`border-radius: 9999px`)
- **Thumb Hover:** `#be123c`
