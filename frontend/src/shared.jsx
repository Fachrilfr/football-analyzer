import { createContext, useContext } from "react";

export const PageContext = createContext(null);

export function Token() {
  const { token } = useContext(PageContext);
  return <input type="hidden" name="token" value={token} />;
}

const players = [
  [8,50], [23,21], [23,72], [37,45], [51,25], [63,57],
  [91,49], [74,19], [76,71], [61,38], [49,67], [36,24],
];

export function Pitch() {
  return <div className="pitch" aria-hidden="true"><div className="field">
    <i className="mid" /><i className="circle" /><i className="box left" /><i className="box right" />
    {players.map(([x, y], i) => <b key={i} className={i >= 6 ? "away" : undefined}
      style={{ left: x + "%", top: y + "%" }} />)}
  </div></div>;
}
