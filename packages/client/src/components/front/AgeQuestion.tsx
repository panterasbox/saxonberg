/**
 * AgeQuestion — the panel's second step (front-page D12; `SignIn.dc.html`'s
 * `age` and `under` states).
 *
 * *What year were you born?* — a Year and a Month, *Continue*, and *We keep
 * only whether you are 13 or older.* with the two policies. *Continue* with
 * either left unset does nothing (as drawn). The answer is decided here, in
 * the browser ({@link isThirteenOrOlder}); the caller remembers it and either
 * proceeds or shows {@link AgeRefusal}, which has no control that leaves it.
 */

import React from "react";
import styled from "styled-components";
import { BIRTH_MONTHS, birthYears, isThirteenOrOlder } from "../../services/age";
import { FRONT, SERIF } from "./Bands";

const Step = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;

  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 24px;
    line-height: 1.2;
  }
`;

const Fields = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    color: ${FRONT.soft};
  }
  select {
    width: 100%;
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 12px;
    background: ${FRONT.deep};
    color: ${FRONT.fg};
    border: 1px solid ${FRONT.control};
    border-radius: 3px;
    font: inherit;
    font-size: 16px;
  }
`;

const Continue = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  box-sizing: border-box;
  padding: 0 16px;
  background: ${FRONT.seal};
  color: ${FRONT.ink};
  border: 1px solid ${FRONT.ink};
  border-radius: 3px;
  font: inherit;
  font-weight: 600;
  font-size: 16px;
  cursor: pointer;
`;

const Note = styled.p`
  margin: 0;
  color: ${FRONT.soft};
  font-size: 14px;

  a {
    color: ${FRONT.gold};
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const Refusal = styled.p`
  margin: 0;
  font-family: ${SERIF};
  font-weight: 600;
  font-size: 24px;
  line-height: 1.2;
`;

/** Where the two policies are: the front page's own URL (D27). */
export const TERMS_HREF = "?policy=terms";
export const PRIVACY_HREF = "?policy=privacy";

export function AgeQuestion({
  onAnswer,
  now = new Date(),
}: {
  /** Called once with the answer: 13 or older, or not. */
  onAnswer: (thirteenOrOlder: boolean) => void;
  now?: Date;
}): JSX.Element {
  const [year, setYear] = React.useState("");
  const [month, setMonth] = React.useState("");
  const go = (): void => {
    if (year === "" || month === "") return;
    onAnswer(isThirteenOrOlder(Number(year), Number(month), now));
  };
  return (
    <Step data-testid="age-question">
      <h2>What year were you born?</h2>
      <Fields>
        <label>
          Year
          <select value={year} onChange={(e) => setYear(e.target.value)} data-testid="age-year">
            <option value="">Year</option>
            {birthYears(now).map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label>
          Month
          <select value={month} onChange={(e) => setMonth(e.target.value)} data-testid="age-month">
            <option value="">Month</option>
            {BIRTH_MONTHS.map((m, i) => (
              <option key={m} value={String(i)}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </Fields>
      <Continue type="button" onClick={go} data-testid="age-continue">
        Continue
      </Continue>
      <Note>
        We keep only whether you are 13 or older. <a href={TERMS_HREF}>Terms of use</a> ·{" "}
        <a href={PRIVACY_HREF}>Privacy</a>
      </Note>
    </Step>
  );
}

/** The refusal: one line, and no way back to the question. */
export function AgeRefusal(): JSX.Element {
  return <Refusal data-testid="age-refusal">Sorry — you need to be 13 or older to play Saxonberg.</Refusal>;
}
