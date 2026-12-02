

export function InnerLoop() {
  return (
    <section className="min-w-0 border-t border-t-ink border-b border-b-[color:var(--hairline)] pt-[0.3rem] pb-[0.35rem]" aria-labelledby="ov-inner-loop-title">
      <header className="flex flex-wrap items-baseline gap-[0.15rem_0.75rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[600] [&_h2]:text-[0.72rem] [&_h2]:leading-[normal] [&_p]:m-0 [&_p]:text-[0.62rem] [&_p]:leading-[1.3] [&_p]:opacity-[0.7]">
        <h2 id="ov-inner-loop-title">Guarana inner loop</h2>
        <p>A working model, not a live status.</p>
      </header>
      <ol className="grid grid-cols-[repeat(4,minmax(0,1fr))] list-none m-0 mt-[0.25rem] p-0 border-t border-[color:var(--hairline)] [counter-reset:ov-inner-step] [@media(max-width:560px)]:grid-cols-[repeat(2,minmax(0,1fr))] [&>li]:min-w-0 [&>li]:[counter-increment:ov-inner-step] [&>li]:border-l [&>li]:border-[color:var(--hairline)] [&>li]:pt-[0.22rem] [&>li]:px-2 [&>li]:pb-0 [&>li:first-child]:border-l-0 [&>li:first-child]:pl-0 [&>li:nth-child(1)]:[--ov-loop-accent:var(--guarana)] [&>li:nth-child(2)]:[--ov-loop-accent:var(--leaf)] [&>li:nth-child(3)]:[--ov-loop-accent:var(--amber)] [&>li:nth-child(4)]:[--ov-loop-accent:var(--ink)] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[0.68rem] [&_h3]:leading-[1.3] [&_h3::before]:[content:counter(ov-inner-step)'_'] [&_h3::before]:text-[color:var(--ov-loop-accent)] [&_h3::before]:font-mono [&_h3::before]:font-[500] [&_h3::before]:text-[0.58rem] [&_h3::before]:leading-[normal] [&_p]:mt-[0.08rem] [&_p]:mb-0 [&_p]:text-[0.64rem] [&_p]:leading-[1.3] [&_p]:[overflow-wrap:anywhere] [&_p]:opacity-[0.76] [@media(max-width:560px)]:[&>li:nth-child(odd)]:border-l-0 [@media(max-width:560px)]:[&>li:nth-child(odd)]:pl-0 [@media(max-width:560px)]:[&>li:nth-child(n+3)]:border-t [@media(max-width:560px)]:[&>li:nth-child(n+3)]:border-[color:var(--hairline)] [@media(max-width:560px)]:[&>li:nth-child(n+3)]:pt-[0.3rem]" aria-label="Four ordered stages of the Guarana inner loop">
        <li><h3>Perceive</h3><p>Take in context.</p></li>
        <li><h3>Think</h3><p>Make sense of it.</p></li>
        <li><h3>Act</h3><p>Carry out a choice.</p></li>
        <li><h3>Observe</h3><p>Check the result.</p></li>
      </ol>
    </section>
  );
}
