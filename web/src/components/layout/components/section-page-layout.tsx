/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  Children,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { Main } from "./main";
import { PageFooterProvider } from "./page-footer";

type SlotProps = { children?: ReactNode };

function SectionPageLayoutTitle(_props: SlotProps) {
  return null;
}
SectionPageLayoutTitle.displayName = "SectionPageLayout.Title";

function SectionPageLayoutActions(_props: SlotProps) {
  return null;
}
SectionPageLayoutActions.displayName = "SectionPageLayout.Actions";

function SectionPageLayoutContent(_props: SlotProps) {
  return null;
}
SectionPageLayoutContent.displayName = "SectionPageLayout.Content";

function SectionPageLayoutBreadcrumb(_props: SlotProps) {
  return null;
}
SectionPageLayoutBreadcrumb.displayName = "SectionPageLayout.Breadcrumb";

/** 页头骨架（hc75 · flat）：大标题 + 一行说明 + 右侧动作，底部一道发丝线。
 * 没有 eyebrow 小标、没有色块、没有装饰图标——只留排版层级。 */
function PageHeader({
  title,
  breadcrumb,
  actions,
  stackActionsOnMobile,
}: {
  title: ReactNode;
  breadcrumb: ReactNode;
  actions: ReactNode;
  stackActionsOnMobile?: boolean;
}) {
  const titleBox = stackActionsOnMobile
    ? "min-w-0 flex-1 max-sm:basis-full"
    : "min-w-0 flex-1";

  return (
    <div className="border-border shrink-0 border-b px-4 pt-6 pb-4 sm:px-8 sm:pt-8 sm:pb-5">
      {breadcrumb != null && (
        <div className="text-muted-foreground mb-2 text-[11px] tracking-[0.1em] uppercase">
          {breadcrumb}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className={titleBox}>
          <h1 className="text-[22px] leading-none font-semibold tracking-[-0.02em] sm:text-[26px]">
            {title}
          </h1>
        </div>
        {actions}
      </div>
    </div>
  );
}

export type SectionPageLayoutProps = {
  children: ReactNode;
  fixedContent?: boolean;
  stackActionsOnMobile?: boolean;
};

export function SectionPageLayout(props: SectionPageLayoutProps) {
  const [footerContainer, setFooterContainer] = useState<HTMLDivElement | null>(
    null,
  );

  let title: ReactNode = null;
  let actions: ReactNode = null;
  let content: ReactNode = null;
  let breadcrumb: ReactNode = null;

  Children.forEach(props.children, (node) => {
    if (!isValidElement(node)) return;
    const child = node as ReactElement<SlotProps>;
    if (child.type === SectionPageLayoutTitle) title = child.props.children;
    else if (child.type === SectionPageLayoutActions) {
      actions = child.props.children;
    } else if (child.type === SectionPageLayoutContent) {
      content = child.props.children;
    } else if (child.type === SectionPageLayoutBreadcrumb) {
      breadcrumb = child.props.children;
    }
  });

  const actionsRow =
    actions != null ? (
      <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-x-4">
        {actions}
      </div>
    ) : null;

  return (
    <PageFooterProvider container={footerContainer}>
      <Main>
        <PageHeader
          title={title}
          breadcrumb={breadcrumb}
          actions={actionsRow}
          stackActionsOnMobile={props.stackActionsOnMobile}
        />

        <div
          className={
            props.fixedContent
              ? "min-h-0 flex-1 overflow-hidden px-4 pt-4 pb-4 sm:px-8"
              : "min-h-0 flex-1 overflow-auto px-4 pt-5 pb-8 sm:px-8"
          }
        >
          {content}
        </div>

        <div
          ref={setFooterContainer}
          className="bg-background/90 shrink-0 border-t px-4 py-2.5 empty:hidden sm:px-6 sm:py-3"
        />
      </Main>
    </PageFooterProvider>
  );
}

SectionPageLayout.Title = SectionPageLayoutTitle;
SectionPageLayout.Actions = SectionPageLayoutActions;
SectionPageLayout.Content = SectionPageLayoutContent;
SectionPageLayout.Breadcrumb = SectionPageLayoutBreadcrumb;
