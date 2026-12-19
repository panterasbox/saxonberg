/**
 * Illustration — ⭐ **the one picture every screen draws** (images plan
 * D13, G7): a card's plate, a tooltip's thumbnail, a room card's picture,
 * the char-gen picker's plate, a roster portrait, a wiki image.
 *
 * It keeps the picture's declared shape and never crops it (`contain`),
 * and puts the image's **line** beneath it — *school of Art Deco ·
 * gpt-image-2.6, 2026* — fetched by key and cached for the session. A key
 * with no record (a player's own mark) has no line, and none is shown.
 *
 * ⭐ The line shows everywhere; the CLICK exists only where a command can
 * be typed (owner, G7): a site that hands `onSendCommand` makes the
 * picture a command link — `illustrate <depicts>`, which opens its label —
 * and one that does not (char-gen, character select, the start screen)
 * shows the line alone.
 *
 * A broken key hides the whole figure rather than leaving a broken-image
 * icon: a missing asset is not information.
 */

import * as React from "react";
import styled from "styled-components";
import type { IllustrationShape, StuffKind } from "@saxonberg/types";
import { mediaUrl } from "../../config";
import { useIllustrationLine } from "../../services/illustrationLine";
import { tokens } from "../ui";

/** The aspect a declared shape is drawn at. */
export const ILLUSTRATION_ASPECT: Record<IllustrationShape, string> = {
  wide: "16 / 9",
  tall: "4 / 5",
  square: "1 / 1",
};

/** The shape a thing of this kind is drawn at when it declares none: a place wide, a body tall, the rest square. */
export function defaultIllustrationShape(kind: StuffKind): IllustrationShape {
  return kind === "location" ? "wide" : kind === "agent" ? "tall" : "square";
}

const Figure = styled.figure`
  margin: 0;
  min-width: 0;
`;

const DefaultImg = styled.img<{ $shape?: IllustrationShape }>`
  display: block;
  width: 100%;
  ${(p) => (p.$shape ? `aspect-ratio: ${ILLUSTRATION_ASPECT[p.$shape]};` : "")}
  object-fit: contain;
  background: ${tokens.color.paper};
  border-radius: ${tokens.radius.sm};
`;

/** The picture as a command link — unstyled, so the image is what you see. */
const Link = styled.button`
  all: unset;
  display: block;
  cursor: pointer;
  border-radius: ${tokens.radius.sm};
  &:hover img,
  &:focus-visible img {
    outline: 1px solid ${tokens.color.accent};
    outline-offset: 1px;
  }
`;

/**
 * The line — wall text, out of the fiction like a receipt: small, quiet,
 * under a hairline.
 */
const Line = styled.figcaption`
  margin-top: 3px;
  padding-top: 2px;
  border-top: 1px solid ${tokens.color.borderMuted};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  line-height: 1.3;
  letter-spacing: 0.01em;
  color: ${tokens.color.fgMuted};
`;

export interface IllustrationProps {
  /** The bucket-relative media key (`species/lambret.png`, `local/<id>.svg`). */
  imageKey: string;
  /** The node it is of — what its click opens the label of. Absent → the line's answer, if it names one. */
  depicts?: string;
  /** Its declared shape; absent → the site's own image decides. */
  shape?: IllustrationShape;
  alt?: string;
  /** ⭐ Where a command can be typed: present makes the picture open its label. */
  onSendCommand?: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
  /** The site's own image element (its size and register); absent → contain at `shape`. */
  img?: React.ComponentType<React.ImgHTMLAttributes<HTMLImageElement> & { $shape?: IllustrationShape }>;
  /** The figure's own layout at this site (float, width). */
  className?: string;
  /** The image's test id, as the site has always named it. */
  testId?: string;
  loading?: "lazy" | "eager";
  /**
   * False where the site sets the line elsewhere ({@link IllustrationLine})
   * — a thumbnail too narrow to carry words beneath it.
   */
  line?: boolean;
}

export function Illustration({
  imageKey,
  depicts,
  shape,
  alt = "",
  onSendCommand,
  onCommandPreview,
  img: Img = DefaultImg,
  className,
  testId,
  loading,
  line = true,
}: IllustrationProps): React.ReactElement | null {
  const [broken, setBroken] = React.useState(false);
  const answer = useIllustrationLine(line || onSendCommand ? imageKey : null);
  React.useEffect(() => setBroken(false), [imageKey]);
  if (broken) return null;
  const node = depicts ?? answer?.depicts;
  const command = onSendCommand && node ? `illustrate ${node}` : null;
  const picture = (
    <Img
      data-testid={testId}
      data-shape={shape}
      src={mediaUrl(imageKey)}
      alt={alt}
      $shape={shape}
      {...(loading ? { loading } : {})}
      onError={() => setBroken(true)}
    />
  );
  return (
    <Figure className={className} data-testid="illustration" data-key={imageKey}>
      {command ? (
        <Link
          type="button"
          data-testid="illustration-link"
          aria-label={command}
          onClick={() => onSendCommand!(command)}
          onMouseEnter={() => onCommandPreview?.(command)}
          onMouseLeave={() => onCommandPreview?.(null)}
        >
          {picture}
        </Link>
      ) : (
        picture
      )}
      {line && answer ? <Line data-testid="illustration-line">{answer.line}</Line> : null}
    </Figure>
  );
}

const LooseLine = styled.div`
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  line-height: 1.3;
  color: ${tokens.color.fgMuted};
`;

/**
 * An image's line on its own, for a site whose picture is too small to
 * carry it beneath (a roster thumbnail): the same words, set beside it.
 * Nothing for a key with no record.
 */
export function IllustrationLine({ imageKey }: { imageKey: string | null | undefined }): React.ReactElement | null {
  const answer = useIllustrationLine(imageKey);
  return answer ? <LooseLine data-testid="illustration-line">{answer.line}</LooseLine> : null;
}
