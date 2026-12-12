# Lucide sidebar icons

The eight `nav-*` SVG entries in `renderer/app.js` are embedded from the official
[Lucide repository](https://github.com/lucide-icons/lucide), release
[1.48.0](https://github.com/lucide-icons/lucide/releases/tag/1.48.0), published on
2026-09-24. The exact upstream commit is
`f53e5bfff0f909f3f451933538744330650d3ce0`.

These icons are distributed under the ISC license. The complete upstream license,
including its notices for Feather-derived icons, is retained in
[lucide-LICENSE.txt](./lucide-LICENSE.txt). This directory is included in application
packages through the existing `assets/**/*` rule.

| Local key | Official icon and source |
| --- | --- |
| `nav-overview` | [layout-dashboard.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/layout-dashboard.svg) |
| `nav-sites` | [layout-grid.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/layout-grid.svg) |
| `nav-calendar` | [calendar-days.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/calendar-days.svg) |
| `nav-chat` | [messages-square.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/messages-square.svg) |
| `nav-history` | [rotate-ccw-clock.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/rotate-ccw-clock.svg) |
| `nav-downloads` | [folder-down.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/folder-down.svg) |
| `nav-automation` | [workflow.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/workflow.svg) |
| `nav-settings` | [settings-2.svg](https://github.com/lucide-icons/lucide/blob/f53e5bfff0f909f3f451933538744330650d3ce0/icons/settings-2.svg) |

`history` is a deprecated alias of `rotate-ccw-clock` in this release; the local
navigation key remains `nav-history`.

The 24-by-24 view boxes and all geometry attributes are unchanged. Whitespace and
the outer SVG wrapper are adapted for the existing `iconMarkup` renderer: element
size is controlled by CSS, common color/stroke attributes are supplied at render
time, and decorative icons have `aria-hidden="true"` because adjacent navigation
text supplies their label. No network request or additional runtime dependency is
required. Existing non-navigation icon entries and third-party site icons are not
replaced.
