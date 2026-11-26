import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { MochiExperience, type ExperienceState } from './experience.ts'
import './style.css'

const initial: ExperienceState = { step: 'idle', progress: 0, automatic: false, ready: false, finishClicks: 0, folds: [0, 0, 0, 0] }
const steps = ['청포도 준비', '요거트 코팅', '모찌 감싸기', '완성']
const copy = {
  idle: { label: 'A LITTLE GREEN PERSONALITY', title: '안녕. 나, 모찌가 된대.', body: '말랑한 청포도를 톡 눌러 시작해 보세요.', message: '오늘의 재료: 조금 멍한 청포도 한 알.' },
  prepare: { label: '01 / MEET YOUR GRAPE', title: '어? 나를요?', body: '청포도를 준비했어요!', message: '청포도를 준비했어요!' },
  coat: { label: '02 / MAKE IT CREAMY', title: '요거트를 쓱— 쓱.', body: '누른 채 청포도 표면을 골고루 문질러 주세요.', message: '눈도 입술도, 크림 속으로 안녕.' },
  wrap: { label: '03 / STRETCH & TUCK', title: '쭉 당겨, 포근하게.', body: '반죽의 네 가장자리를 하나씩 가운데로 당겨 주세요.', message: '손을 놓으면 탱글. 말랑한 모찌 피로 감싸는 중.' },
  finishing: { label: 'A SOFT LITTLE MOMENT', title: '말랑해지는 중…', body: '모찌 피가 청포도를 포근하게 감싸고 있어요.', message: '조금만 기다려 주세요. 이제 거의 다 됐어요.' },
  finish: { label: '04 / MADE BY YOU', title: '잘 만들었어요, 파티시에.', body: '한 번 누르면 탱글! 한 번 더 누르면 속이 보여요.', message: '한정선 청포도 요거트 모찌 완성!' },
  cut: { label: 'THE INSIDE STORY', title: '겉은 말랑, 속은 상큼.', body: '얇은 모찌 피, 두툼한 요거트, 청포도 한 알.', message: '한정선 청포도 요거트 모찌 완성!' },
}

function MochiApp() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<MochiExperience | null>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLDivElement>(null)
  const [state, setState] = useState(initial)
  const [error, setError] = useState('')
  const index = state.step === 'idle' || state.step === 'prepare' ? 0 : state.step === 'coat' ? 1 : state.step === 'wrap' || state.step === 'finishing' ? 2 : 3
  const text = copy[state.step], complete = state.step === 'finish' || state.step === 'cut'

  useEffect(() => {
    document.title = 'PLAY WITH YOUR MOCHI — 한정선'
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', '#f7f6ef')
    let alive = true, experience: MochiExperience | null = null
    try {
      experience = new MochiExperience(canvas.current!, value => { if (alive) setState(value) })
      engine.current = experience
      void experience.initialize().catch(() => { if (alive) setError('화면을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.') })
    } catch { setError('3D 화면을 실행하지 못했어요. WebGL을 지원하는 브라우저에서 다시 열어 주세요.') }
    const intro = gsap.fromTo(heading.current, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 1.15, ease: 'power2.out' })
    return () => { alive = false; intro.kill(); experience?.dispose(); engine.current = null }
  }, [])

  return <main className="mochi-page" data-step={state.step} onPointerMove={event => {
    if (cursor.current) cursor.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`
  }}>
    <canvas ref={canvas} id="mochi-canvas" tabIndex={0} role="application"
      aria-label="청포도 요거트 모찌 만들기. 청포도를 클릭하고, 누른 채 표면을 문질러 요거트를 바릅니다. 반죽 네 가장자리를 안쪽으로 드래그해 감쌉니다. 완성 후 한 번 클릭하면 튀고, 두 번째 클릭하면 단면이 열립니다. 자동 만들기 버튼으로 모든 과정을 체험할 수도 있습니다."
      aria-describedby="mochi-instruction" />
    {!state.ready && <img className="mochi-loading-grape" src={`${import.meta.env.BASE_URL}mochi/grape-character.png`} alt="작은 검정 눈과 두툼한 초록 입술을 가진 청포도 캐릭터" />}
    <header className="mochi-header">
      <a className="mochi-brand" href="./" aria-label="워크숍으로 돌아가기"><strong>한정선</strong><span>HAN JEONG SEON</span></a>
      <span className="mochi-edition">A SMALL MOMENT OF SWEETNESS.<br /><b>INTERACTIVE DESSERT ATELIER / 004</b></span>
      <span className="mochi-corner"><i /> MADE SOFT. MADE BY YOU.</span>
    </header>

    <div className="mochi-title" ref={heading}>
      <p>GOOD THINGS TAKE A LITTLE PLAY.</p>
      <h1>PLAY WITH <br />YOUR <em>MOCHI.</em></h1>
      <div className="mochi-ingredients"><span>청포도</span><i>×</i><span>요거트</span><i>×</i><span>찹쌀</span></div>
    </div>

    <aside className="mochi-instruction" id="mochi-instruction">
      <span className="instruction-tag">{text.label}</span>
      <h2>{text.title}</h2><p>{text.body}</p>
      {(state.step === 'coat' || state.step === 'wrap') && <div className="mochi-progress" role="progressbar" aria-label={steps[index]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progress * 100)}><span style={{ width: `${state.progress * 100}%` }} /><b>{String(Math.round(state.progress * 100)).padStart(2, '0')}%</b></div>}
      <svg className="mochi-doodle" viewBox="0 0 100 60" aria-hidden="true"><path d="M90 5C98 44 10 13 9 49m-5-8 5 8 10-6" /></svg>
    </aside>

    {state.step === 'wrap' && <div className="wrap-guides" aria-hidden="true">{state.folds.map((fold, i) => {
      const angle = i * Math.PI / 2, radius = 1.88 * (1 - fold * .4)
      return <span key={i} className={`fold-guide ${fold >= .94 ? 'is-folded' : ''}`} style={{ left: `calc(50% + var(--unit) * ${Math.cos(angle) * radius})`, top: `calc(50% - var(--unit) * ${Math.sin(angle) * radius + .06})` } as CSSProperties}>{fold >= .94 ? '✓' : ['←', '↓', '→', '↑'][i]}</span>
    })}</div>}

    <div className="mochi-caption">
      {state.step === 'idle' && <button className="mochi-start" type="button" disabled={!state.ready} onClick={() => engine.current?.start()}>{state.ready ? 'CLICK TO MAKE MOCHI' : 'PREPARING SOMETHING SOFT…'} <span>↗</span></button>}
      {state.step !== 'idle' && <p className={complete ? 'completion-message' : ''} role="status" aria-live="polite">{text.message}</p>}
      {state.step === 'finish' && state.finishClicks === 1 && <span className="second-click-hint">한 번 더 톡! 안쪽을 볼까요?</span>}
    </div>

    <footer className="mochi-footer">
      <span className="mochi-footer-note">SOFT THINGS.<br />GOOD THINGS.</span>
      <nav className="mochi-steps" aria-label="모찌 만들기 진행 단계">{steps.map((step, i) => <span key={step} className={i === index ? 'is-current' : i < index ? 'is-done' : ''} aria-current={i === index ? 'step' : undefined}><b>0{i + 1}</b><span>{step}</span><i /></span>)}</nav>
      {complete ? <button className="mochi-auto make-again" onClick={() => engine.current?.reset()}>MAKE AGAIN <span>↻</span></button> : <button className="mochi-auto" disabled={!state.ready || state.automatic} onClick={() => engine.current?.automaticFinish()}>{state.automatic ? '말랑하게 만드는 중…' : '손 대신 자동으로 만들기'} <span>{state.automatic ? '· · ·' : '↗'}</span></button>}
    </footer>
    <div ref={cursor} className={`cream-cursor ${state.step === 'coat' && !state.automatic ? 'is-visible' : ''}`} aria-hidden="true"><span /></div>
    {error && <p className="mochi-error" role="alert">{error}</p>}
  </main>
}

createRoot(document.querySelector<HTMLDivElement>('#app')!).render(<MochiApp />)
