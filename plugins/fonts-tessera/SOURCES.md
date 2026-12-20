# Where the bundled fonts come from

Each file in [renderer/fonts](renderer/fonts) is the upstream project's own
`woff2` file, copied unchanged and not subsetted. Some of these fonts have
Reserved Font Names, so a modified copy would have to be renamed. Shipping the
published files avoids that. See
[docs/font-roles-design.md](../../docs/font-roles-design.md#ofl-fonts-ship-upstream-files-unchanged).

All five are under the SIL Open Font License 1.1. Each project's licence file
is in [renderer/fonts/licenses](renderer/fonts/licenses).

| Font                       | Version | Source                                                                                                                   | File                                                                                 | SHA-256                                                            |
| -------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Inter                      | 4.1     | <https://github.com/rsms/inter/releases/tag/v4.1> (`Inter-4.1.zip`, `web/`)                                              | `InterVariable.woff2`                                                                | `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3` |
| Source Sans 3              | 3.052R  | <https://github.com/adobe-fonts/source-sans/releases/tag/3.052R> (`WOFF2-source-sans-3.052R.zip`, `WOFF2/VF/`)           | `SourceSans3VF-Upright.ttf.woff2`                                                    | `5f16566f7a40d39b339ad26be151fa5a1ab1f0c2574c7a2e619765584a1acbd8` |
| Source Serif 4             | 4.005R  | <https://github.com/adobe-fonts/source-serif/releases/tag/4.005R> (`source-serif-4.005_WOFF2.zip`, `VAR/`)               | `SourceSerif4Variable-Roman.ttf.woff2`                                               | `940a76eda1388de39d38c8e7a79bf6ea058a387faee0a9f33c8d25c6ba05e1be` |
| Atkinson Hyperlegible Next | 2.001   | <https://github.com/googlefonts/atkinson-hyperlegible-next/tree/7925f50f649b3813257faf2f4c0b381011f434f1/fonts/webfonts> | `AtkinsonHyperlegibleNext[wght].woff2`                                               | `abde1ad5cf78b9ac575ef90d991f2e9101eb0b3b6668bde9a00e2e1e27d99afd` |
| JetBrains Mono             | 2.304   | <https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304> (`JetBrainsMono-2.304.zip`, `fonts/webfonts/`)          | `JetBrainsMono-{Thin,ExtraLight,Light,Regular,Medium,SemiBold,Bold,ExtraBold}.woff2` | see below                                                          |

JetBrains Mono's files:

| File                             | SHA-256                                                            |
| -------------------------------- | ------------------------------------------------------------------ |
| `JetBrainsMono-Thin.woff2`       | `01c7c4cd01380e75fb1b5ff9900508afcd89a83d0b0e6f70e96ede53183ab53a` |
| `JetBrainsMono-ExtraLight.woff2` | `e7964fc553a794d00167f168dc174fdd19b083c30ad213bfc2e6a95876912a44` |
| `JetBrainsMono-Light.woff2`      | `43eb798d59b557c3d87c1402ce684b3fda1ad66bf7ec8021b0a43dc31ad9c572` |
| `JetBrainsMono-Regular.woff2`    | `a9cb1cd82332b23a47e3a1239d25d13c86d16c4220695e34b243effa999f45f2` |
| `JetBrainsMono-Medium.woff2`     | `086c48dfbea9ddaff1320f7e09399b8e2924e88ce67453721255db3bdbb5a353` |
| `JetBrainsMono-SemiBold.woff2`   | `918edad542a1da608fd2ba8daebaff9ac802309103fe760eed465b8b4e47faf1` |
| `JetBrainsMono-Bold.woff2`       | `c503cc5ec5f8b2c7666b7ecda1adf44bd45f2e6579b2eba0fc292150416588a2` |
| `JetBrainsMono-ExtraBold.woff2`  | `88097a36a292c145a14394f1fd5133f76b9a3d6fdb133834b2c94a3db61dd39a` |

Each font gives equal-width digits with `font-variant-numeric: tabular-nums`,
which the `register` and `figures` roles depend on. Inter, Source Serif 4 and
Atkinson Hyperlegible Next do it through their `tnum` feature. Source Sans 3's
default digits are already tabular, and JetBrains Mono is monospaced.
