// The symbols of AnTT's text, and the names by which they are typed: `\to` gives →.
//
// Those that occur in the .antt and .rt files of Rattle's repository come first. The names follow
// Lean's and Agda's editors where those agree. No name is a single letter, since `\n` and the like
// are escapes in strings.

const TABLE = `
→ to ->
λ lam lambda fun
≡ == equiv
× times x-
ℕ nat bN
∷ :: cons
◌ hole o.
𝓁 ell ll
ℓ l- bell
⦃ {{ lbb
⦄ }} rbb
≤ le <=
≥ ge >=
≢ ==n nequiv
≠ ne /=
∙ . cdot trans
· cdotp centerdot
• bullet
● cbullet
⨾ ;; seq
⨟ zseq
↦ mapsto |->
← from <-
↔ iff <->
⊎ uplus u+
¬ not neg
⊥ bot false
⊤ top true
⊑ sqle [=
⊏ sqlt
⊔ sqcup lub
⊓ sqcap glb
⊢ vdash |-
⊣ dashv -|
∗ ast sep
⋆ star
⁻ ^- inv
± pm +-
⊕ oplus o+
⊖ ominus o-
⊗ otimes ox
⊙ odot
⊚ ocirc
⊛ oast o*
▸ tri subst
▹ rhd
▷ later rhd-
◁ lhd
⊳ vartri
▶ play
◀ playback
⇛ Rrightarrow r3
⇒ => Rightarrow
⇐ Leftarrow
⇔ <=> Leftrightarrow
↝ leadsto
↠ ->> twoheadrightarrow
↑ uparrow
↓ downarrow
✕ cross
∥ parallel ||
∣ mid divides
≔ := coloneq
≈ approx ~~
∼ sim
≋ ~~~
≃ simeq ~-
≅ cong iso
≐ doteq
≣ ===
≺ prec
≼ preceq
⪯ precle
∈ in mem
∉ notin
⊂ subset
⊆ sub= subseteq
⊇ sup= supseteq
∪ cup union
∩ cap inter
∅ empty emptyset
∖ setminus
∧ and wedge
∨ or vee
∀ all forall
∃ ex exists
∘ comp circ
∑ sum
∏ prod
∫ int
√ sqrt
÷ div
∸ -. monus
− minus
½ half
∎ qed
≟ =?
… ...
— ---
§ sect
∞ infty
□ box
◯ bigcirc
♭ flat
♯ sharp
⟨ < langle
⟩ > rangle
⟪ <<< llangle
⟫ >>> rrangle
⟦ [[ lsem
⟧ ]] rsem
⌜ ulc ulcorner
⌝ urc urcorner
« << laquo
» >> raquo
⋙ >>-
⤚ tail
ℤ bZ integer
ℚ bQ rat
ℝ bR real
ℂ bC
𝕀 bI interval
𝔽 bF cof
𝔼 bE
𝔅 fB
𝔘 fU
𝟘 b0 bzero
𝟙 b1 bone
𝟚 b2
𝓐 cA
𝓑 cB
𝓒 cC
𝓓 cD
𝓔 cE
𝓕 cF
𝓖 cG
𝓘 cI
𝓛 cL
𝓜 cM
𝓝 cN
𝓞 cO
𝓟 cP
𝓠 cQ
𝓡 cR
𝓢 cS
𝓣 cT
𝓤 cU
𝓥 cV
𝓦 cW
𝓗 cH
𝓙 cJ
𝓚 cK
𝓧 cX
𝓨 cY
𝓩 cZ
α alpha
β beta
γ gamma
δ delta
ε eps epsilon
ζ zeta
η eta
θ theta
ι iota
κ kappa
μ mu
ν nu
ξ xi
π pi
ρ rho
σ sigma
ς varsigma
τ tau
υ upsilon
φ phi
χ chi
ψ psi
ω omega
ϝ digamma
Γ Gamma
Δ Delta
Θ Theta
Λ Lambda
Ξ Xi
Π Pi
Σ Sigma
Υ Upsilon
Φ Phi
Ψ Psi
Ω Omega
₀ _0
₁ _1
₂ _2
₃ _3
₄ _4
₅ _5
₆ _6
₇ _7
₈ _8
₉ _9
₊ _+
₋ _-
ₐ _a
ₑ _e
ₕ _h
ᵢ _i
ⱼ _j
ₖ _k
ₗ _l
ₘ _m
ₙ _n
ₚ _p
ᵣ _r
ₛ _s
ₜ _t
ᵤ _u
ᵥ _v
ₓ _x
⁰ ^0
¹ ^1
² ^2
³ ^3
⁴ ^4
⁵ ^5
⁶ ^6
⁷ ^7
⁸ ^8
⁹ ^9
⁺ ^+
ᵃ ^a
ᵇ ^b
ᶜ ^c
ᵈ ^d
ᵉ ^e
ᶠ ^f
ᵍ ^g
ʰ ^h
ⁱ ^i
ʲ ^j
ᵏ ^k
ˡ ^l
ᵐ ^m
ⁿ ^n
ᵒ ^o op
ᵖ ^p
ʳ ^r
ˢ ^s
ᵗ ^t
ᵘ ^u
ᵛ ^v
ʷ ^w
ˣ ^x
ʸ ^y
ᶻ ^z
ᴬ ^A
ᴮ ^B
ᴰ ^D
ᴱ ^E
ᴴ ^H
ᴵ ^I
ᴶ ^J
ᴷ ^K
ᴸ ^L
ᴹ ^M
ᴺ ^N
ᴼ ^O
ᴾ ^P
ᴿ ^R
ᵀ ^T
ᵁ ^U
ⱽ ^V
ᵂ ^W
`;

/** From a symbol to the names that give it, the one to show first. */
export const namesOf: ReadonlyMap<string, readonly string[]> = new Map(
  TABLE.trim()
    .split('\n')
    .map((line) => {
      const [symbol = '', ...names] = line.split(' ');
      return [symbol, names] as const;
    }),
);

/** From a name, without its backslash, to its symbol. */
export const symbolOf: ReadonlyMap<string, string> = new Map(
  [...namesOf].flatMap(([symbol, names]) => names.map((name) => [name, symbol] as const)),
);

const allNames = [...symbolOf.keys()];

function isInText(before: string): boolean {
  // `b'\n'` too: no name starts just behind a quote.
  return before.endsWith("'") || (before.replace(/\\./g, '').match(/"/g)?.length ?? 0) % 2 === 1;
}

/** The unfinished name that ends this text, for the completion list. It starts with its backslash. */
export function nameBefore(text: string): string | undefined {
  const found = /\\[^\s\\]*$/.exec(text)?.[0];
  return found !== undefined && !isInText(text.slice(0, -found.length)) ? found : undefined;
}

export interface Replacement {
  readonly start: number;
  readonly end: number;
  readonly symbol: string;
}

/**
 * What to replace in a line once `typed` has come after `before`. A name is done when what was
 * typed behind it can't be more of any name: `\to` waits at `\t`, and is done at `\to `.
 */
export function finished(before: string, typed: string): Replacement | undefined {
  const name = nameBefore(before)?.slice(1);
  if (!name) {
    return undefined;
  }
  const symbol = symbolOf.get(name);
  const next = /^\s/.test(typed) ? undefined : name + [...typed][0];
  if (symbol === undefined || (next !== undefined && allNames.some((it) => it.startsWith(next)))) {
    return undefined;
  }
  return { start: before.length - name.length - 1, end: before.length, symbol };
}
