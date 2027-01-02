import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  buildSumTrace,
  createFormulaTrace,
  formulaOperator,
  formulaResult,
  formulaTerm,
} from '../formula.js';
import { toCents } from '../ledger.js';
import ExpenseColumns from './ExpenseColumns.jsx';
import ExpenseRow from './ExpenseRow.jsx';
import { FormulaTarget } from './FormulaInspector.jsx';
import MobileExpenseCard from './MobileExpenseCard.jsx';
import MobileGroupSummary from './MobileGroupSummary.jsx';
import PersonDot from './PersonDot.jsx';

function plainNumber(value) {
  return String(Number(Number(value).toFixed(4)));
}

const EMPTY_TRANSFERS = [];
const SETTLE_UP_HEADER_HEIGHT = 34;
const SETTLE_UP_LANE_HEIGHT = 22;
const SETTLE_UP_BOTTOM_PADDING = 6;
const SETTLE_UP_BADGE_HEIGHT = 16;

export default function ExpenseGroup({
  group,
  groupIndex,
  ledger,
  rows,
  totals,
  settlements,
  settlementChoice = 'greedy',
  onChangeSettlementChoice,
  formatMoney,
  minWidth,
  isMobile = false,
  registerTableScroll,
  unregisterTableScroll,
  moveExpenseUp,
  moveExpenseDown,
  moveExpenseToGroup,
  onMoveGroupByOffset,
  expenseRowProps,
  groupDragType,
  draggedExpense,
  draggedGroup,
  dropTarget,
  draggedGroupRef,
  setDraggedGroup,
  setDropTarget,
  isGroupDrag,
  getDraggedGroupId,
  getGroupDropPosition,
  handleGroupDrop,
  clearGroupDrag,
  addExpense,
  renameGroup,
  updateGroupServiceChargePercent,
  updateGroupDiscountFactor,
  toggleGroup,
  removeGroup,
}) {
  const groupId = group.id;
  const arrowMarkerId = `settle-up-arrowhead-${String(groupId).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const settlementSelectId = `settlement-strategy-${String(groupId).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const serviceChargeEnabled = ledger.serviceChargeEnabled !== false;
  const discountEnabled = ledger.discountEnabled !== false;
  const columnCount = ledger.people.length + 4
    + (serviceChargeEnabled ? 2 : 0)
    + (discountEnabled ? 2 : 0);
  const settlementSpacerCount = 2
    + (serviceChargeEnabled ? 2 : 0)
    + (discountEnabled ? 2 : 0);
  const [discountFactorDraft, setDiscountFactorDraft] = useState(String(group.discountFactor ?? 1));
  const [serviceChargePercentDraft, setServiceChargePercentDraft] = useState(
    String(group.serviceChargePercent ?? 0),
  );
  const tableScrollRef = useRef(null);
  const setTableScrollRef = useCallback((element) => {
    if (tableScrollRef.current && tableScrollRef.current !== element) {
      unregisterTableScroll?.(tableScrollRef.current);
    }
    tableScrollRef.current = element;
    if (element) registerTableScroll?.(element);
  }, [registerTableScroll, unregisterTableScroll]);
  const tableRef = useRef(null);
  const netBalanceRowRef = useRef(null);
  const netBalanceCellsRef = useRef(new Map());
  const [arrowOverlay, setArrowOverlay] = useState(null);
  const transfers = settlements || EMPTY_TRANSFERS;
  const isLastGroup = groupIndex === ledger.groups.length - 1;
  const hasSettleUpArrows = isLastGroup && transfers.length > 0;
  const selectedHubPerson = settlementChoice?.startsWith('hub:')
    ? ledger.people.find((person) => person.id === settlementChoice.slice(4))
    : null;
  const settleUpRowHeight = hasSettleUpArrows
    ? SETTLE_UP_HEADER_HEIGHT
      + transfers.length * SETTLE_UP_LANE_HEIGHT
      + SETTLE_UP_BOTTOM_PADDING
    : null;
  const personName = (personId) => (
    ledger.people.find((person) => person.id === personId)?.name || 'Unknown'
  );
  useEffect(() => {
    setDiscountFactorDraft(String(group.discountFactor ?? 1));
  }, [group.discountFactor]);
  useEffect(() => {
    setServiceChargePercentDraft(String(group.serviceChargePercent ?? 0));
  }, [group.serviceChargePercent]);

  useLayoutEffect(() => {
    if (!hasSettleUpArrows) {
      setArrowOverlay(null);
      return undefined;
    }
    const table = tableRef.current;
    const row = netBalanceRowRef.current;
    const scroll = tableScrollRef.current;
    if (!table || !row || !scroll) return undefined;

    const measure = () => {
      const rowRect = row.getBoundingClientRect();
      const scrollRect = scroll.getBoundingClientRect();
      if (!rowRect.width || !rowRect.height) return;
      const centers = new Map();
      for (const person of ledger.people) {
        const cell = netBalanceCellsRef.current.get(person.id);
        if (!cell) continue;
        const bounds = cell.getBoundingClientRect();
        centers.set(person.id, bounds.left + bounds.width / 2 - rowRect.left);
      }

      const nameWidths = new Map(ledger.people.map((person) => [
        person.id,
        Math.max(38, String(person.name || 'Unknown').length * 5.7 + 22),
      ]));
      const laneY = (index) => (
        SETTLE_UP_HEADER_HEIGHT + index * SETTLE_UP_LANE_HEIGHT + SETTLE_UP_LANE_HEIGHT / 2
      );
      const positionedTransfers = transfers
        .map((transfer, index) => {
          const fromX = centers.get(transfer.fromId);
          const toX = centers.get(transfer.toId);
          if (fromX === undefined || toX === undefined) return null;
          return { transfer, index, fromX, toX };
        })
        .filter(Boolean);

      const personLanes = new Map();
      for (const { transfer, index } of positionedTransfers) {
        for (const personId of [transfer.fromId, transfer.toId]) {
          const lanes = personLanes.get(personId);
          if (lanes) {
            lanes.min = Math.min(lanes.min, index);
            lanes.max = Math.max(lanes.max, index);
          } else {
            personLanes.set(personId, { min: index, max: index });
          }
        }
      }

      // One flat horizontal arrow per vertical lane, so lines never overlap.
      const arrows = positionedTransfers.map(({ transfer, index, fromX, toX }) => {
        const y = laneY(index);
        const direction = toX >= fromX ? 1 : -1;
        const fromWidth = nameWidths.get(transfer.fromId) || 38;
        const toWidth = nameWidths.get(transfer.toId) || 38;
        const startX = fromX + direction * (fromWidth / 2 + 3);
        const endX = toX - direction * (toWidth / 2 + 2);
        const label = formatMoney(transfer.amountCents);
        const labelWidth = Math.max(42, label.length * 5.7 + 12);
        return {
          key: `${transfer.fromId}-${transfer.toId}-${index}`,
          path: `M ${startX.toFixed(1)} ${y.toFixed(1)} H ${endX.toFixed(1)}`,
          label,
          labelX: (startX + endX) / 2,
          labelY: y,
          labelWidth,
        };
      });

      // One endpoint label per person, vertically centered over their lanes.
      const peopleBadges = Array.from(personLanes.entries())
        .map(([personId, lanes]) => {
          const person = ledger.people.find((item) => item.id === personId);
          const x = centers.get(personId);
          if (!person || x === undefined) return null;
          const y = SETTLE_UP_HEADER_HEIGHT
            + ((lanes.min + lanes.max) / 2) * SETTLE_UP_LANE_HEIGHT
            + SETTLE_UP_LANE_HEIGHT / 2;
          const width = nameWidths.get(personId) || 38;
          const height = (lanes.max - lanes.min) * SETTLE_UP_LANE_HEIGHT
            + SETTLE_UP_BADGE_HEIGHT;
          return {
            key: personId,
            name: person.name || 'Unknown',
            color: person.color || '#7068d4',
            x,
            y,
            width,
            height,
          };
        })
        .filter(Boolean);

      const nextOverlay = {
        top: rowRect.top - scrollRect.top + scroll.scrollTop,
        left: rowRect.left - scrollRect.left + scroll.scrollLeft,
        width: rowRect.width,
        height: rowRect.height,
        arrows,
        peopleBadges,
      };
      setArrowOverlay((current) => (
        current && JSON.stringify(current) === JSON.stringify(nextOverlay)
          ? current
          : nextOverlay
      ));
    };

    measure();
    let frame = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(scheduleMeasure)
      : null;
    resizeObserver?.observe(table);
    resizeObserver?.observe(row);
    window.addEventListener('resize', scheduleMeasure);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [hasSettleUpArrows, transfers, ledger.people, formatMoney]);
  const expenses = ledger.expenses.filter((expense) => expense.groupId === groupId);
  const groupRows = rows.filter((row) => row.groupId === groupId);
  const groupTotal = groupRows.reduce((sum, row) => sum + row.discountedCents, 0);
  const groupCharge = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0);
  const groupServiceCharge = groupRows.reduce((sum, row) => sum + row.serviceChargeCents, 0);
  const groupSubtotal = groupRows.reduce((sum, row) => sum + row.totalCents, 0);
  const groupDiscount = groupRows.reduce((sum, row) => sum + row.discountCents, 0);
  const settlement = ledger.people.map((person) => {
    const personTotals = totals.people[person.id] || {};
    const rawBalance = personTotals.balance || 0;
    return {
      person,
      paid: personTotals.paid || 0,
      balance: Math.sign(rawBalance) * Math.round(Math.abs(rawBalance)),
    };
  });

  const groupName = group.name?.trim() || 'Untitled group';
  const groupNameById = new Map(
    ledger.groups.map((item) => [item.id, item.name?.trim() || 'Untitled group']),
  );
  const rowName = (row) => row.name?.trim() || 'Untitled item';
  const rowGroupName = (row) => groupNameById.get(row.groupId) || 'Untitled group';
  const rowRatioTotal = (row) => ledger.people.reduce(
    (sum, person) => sum + (Number(row.ratios?.[person.id]) || 0),
    0,
  );
  const buildMoneyTerms = (sourceRows, valueKey, cellPrefix, detailMeta) => sourceRows.map((row) => (
    formulaTerm(
      rowName(row),
      formatMoney(valueKey(row)),
      `${cellPrefix}:${row.id}`,
      { detailLabel: rowName(row), detailMeta: detailMeta(row) },
    )
  ));

  const groupTotalTrace = buildSumTrace({
    id: `groupTotal:${groupId}`,
    title: `${groupName} · Group total`,
    resultLabel: 'Group total',
    resultValue: formatMoney(groupTotal),
    terms: buildMoneyTerms(groupRows, (row) => row.discountedCents, 'discounted', () => 'Discounted'),
    detailsHeading: `Items in ${groupName}`,
    emptyText: 'This group has no discounted items.',
  });
  const subtotalChargeTrace = buildSumTrace({
    id: `subtotalCharge:${groupId}`,
    title: `${groupName} · Subtotal charge`,
    resultLabel: 'Subtotal charge',
    resultValue: formatMoney(groupCharge),
    terms: buildMoneyTerms(expenses, (row) => toCents(row.amount), 'charge', () => 'Charge'),
    detailsHeading: `Charges in ${groupName}`,
    emptyText: 'This group has no items.',
  });
  const subtotalServiceTrace = buildSumTrace({
    id: `subtotalService:${groupId}`,
    title: `${groupName} · Subtotal service charge`,
    resultLabel: 'Subtotal service charge',
    resultValue: formatMoney(groupServiceCharge),
    terms: buildMoneyTerms(groupRows, (row) => row.serviceChargeCents, 'serviceCharge', () => 'Service charge'),
    detailsHeading: `Service charges in ${groupName}`,
    emptyText: 'This group has no service charges.',
  });
  const subtotalTotalTrace = buildSumTrace({
    id: `subtotalTotal:${groupId}`,
    title: `${groupName} · Subtotal before discount`,
    resultLabel: 'Subtotal total',
    resultValue: formatMoney(groupSubtotal),
    terms: buildMoneyTerms(groupRows, (row) => row.totalCents, 'total', () => 'Total before discount'),
    detailsHeading: `Totals in ${groupName}`,
    emptyText: 'This group has no totals.',
  });
  const subtotalDiscountTrace = buildSumTrace({
    id: `subtotalDiscount:${groupId}`,
    title: `${groupName} · Subtotal discount`,
    resultLabel: 'Subtotal discount',
    resultValue: formatMoney(groupDiscount),
    terms: buildMoneyTerms(groupRows, (row) => row.discountCents, 'discount', () => 'Discount'),
    detailsHeading: `Discounts in ${groupName}`,
    emptyText: 'This group has no discounts.',
  });
  const subtotalDiscountedTrace = buildSumTrace({
    id: `subtotalDiscounted:${groupId}`,
    title: `${groupName} · Subtotal discounted`,
    resultLabel: 'Subtotal discounted',
    resultValue: formatMoney(groupTotal),
    terms: buildMoneyTerms(groupRows, (row) => row.discountedCents, 'discounted', () => 'Discounted'),
    detailsHeading: `Discounted items in ${groupName}`,
    emptyText: 'This group has no discounted items.',
  });
  const subtotalShareTraces = new Map(ledger.people.map((person) => {
    const personShare = groupRows.reduce(
      (sum, row) => sum + (row.shares?.[person.id] || 0),
      0,
    );
    const terms = groupRows
      .filter((row) => (Number(row.ratios?.[person.id]) || 0) > 0)
      .map((row) => formulaTerm(
        rowName(row),
        formatMoney(row.shares?.[person.id] || 0),
        `share:${row.id}:${person.id}`,
        {
          detailLabel: rowName(row),
          detailMeta: `ratio ${plainNumber(Number(row.ratios?.[person.id]) || 0)}`,
          dotColor: person.color,
        },
      ));
    return [person.id, buildSumTrace({
      id: `subtotalShare:${groupId}:${person.id}`,
      title: `${groupName} · ${person.name}'s subtotal share`,
      resultLabel: `${person.name}'s share`,
      resultValue: formatMoney(personShare),
      terms,
      detailsHeading: `${person.name}'s shares in ${groupName}`,
      emptyText: `${person.name} has no shares in this group.`,
    })];
  }));

  let grandTraces = null;
  if (isLastGroup) {
    const allMoneyTerms = (valueKey, cellPrefix, meta) => buildMoneyTerms(
      rows,
      valueKey,
      cellPrefix,
      (row) => meta(row),
    );
    const grandChargeTrace = buildSumTrace({
      id: 'grandCharge',
      title: 'Grand Total · Charge',
      resultLabel: 'Grand Total charge',
      resultValue: formatMoney(totals.charge),
      terms: allMoneyTerms((row) => toCents(row.amount), 'charge', rowGroupName),
      detailsHeading: 'All item charges',
      emptyText: 'There are no item charges.',
    });
    const grandServiceTrace = buildSumTrace({
      id: 'grandService',
      title: 'Grand Total · Service charge',
      resultLabel: 'Grand Total service charge',
      resultValue: formatMoney(totals.serviceCharge),
      terms: allMoneyTerms((row) => row.serviceChargeCents, 'serviceCharge', rowGroupName),
      detailsHeading: 'All service charges',
      emptyText: 'There are no service charges.',
    });
    const grandTotalTrace = buildSumTrace({
      id: 'grandTotal',
      title: 'Grand Total · Before discount',
      resultLabel: 'Grand Total before discount',
      resultValue: formatMoney(totals.total),
      terms: allMoneyTerms((row) => row.totalCents, 'total', rowGroupName),
      detailsHeading: 'All item totals',
      emptyText: 'There are no item totals.',
    });
    const grandDiscountTrace = buildSumTrace({
      id: 'grandDiscount',
      title: 'Grand Total · Discount',
      resultLabel: 'Grand Total discount',
      resultValue: formatMoney(totals.discount),
      terms: allMoneyTerms((row) => row.discountCents, 'discount', rowGroupName),
      detailsHeading: 'All discounts',
      emptyText: 'There are no discounts.',
    });
    const grandDiscountedTrace = buildSumTrace({
      id: 'grandDiscounted',
      title: 'Grand Total · Discounted',
      resultLabel: 'Grand Total discounted',
      resultValue: formatMoney(totals.discounted),
      terms: allMoneyTerms((row) => row.discountedCents, 'discounted', rowGroupName),
      detailsHeading: 'All discounted items',
      emptyText: 'There are no discounted items.',
    });
    const grandShareTraces = new Map(ledger.people.map((person) => {
      const terms = rows
        .filter((row) => (Number(row.ratios?.[person.id]) || 0) > 0)
        .map((row) => formulaTerm(
          rowName(row),
          formatMoney(row.shares?.[person.id] || 0),
          `share:${row.id}:${person.id}`,
          {
            detailLabel: rowName(row),
            detailMeta: rowGroupName(row),
            dotColor: person.color,
          },
        ));
      return [person.id, buildSumTrace({
        id: `grandShare:${person.id}`,
        title: `${person.name} · Share of costs`,
        resultLabel: 'Share of costs',
        resultValue: formatMoney(totals.people[person.id]?.share || 0),
        terms,
        detailsHeading: `${person.name}'s shares across all groups`,
        emptyText: `${person.name} has no split shares.`,
      })];
    }));
    const paidTraces = new Map();
    const netTraces = new Map();
    for (const { person, balance } of settlement) {
      const personTotals = totals.people[person.id] || {};
      const paidCents = personTotals.paid || 0;
      const shareCents = personTotals.share || 0;
      const rawBalance = personTotals.balance || 0;
      const paidTerms = rows
        .filter((row) => row.payer === person.id)
        .map((row) => formulaTerm(
          rowName(row),
          formatMoney(row.discountedCents),
          `discounted:${row.id}`,
          { detailLabel: rowName(row), detailMeta: rowGroupName(row) },
        ));
      paidTraces.set(person.id, buildSumTrace({
        id: `paid:${person.id}`,
        title: `${person.name} · Paid`,
        resultLabel: 'Paid',
        resultValue: formatMoney(paidCents),
        terms: paidTerms,
        detailsHeading: `Expenses paid by ${person.name}`,
        emptyText: `No expenses are paid by ${person.name}.`,
      }));

      const paidRows = rows
        .filter((row) => row.payer === person.id)
        .map((row) => ({
          label: rowName(row),
          meta: rowGroupName(row),
          value: formatMoney(row.discountedCents),
        }));
      const shareRows = rows
        .filter((row) => (Number(row.ratios?.[person.id]) || 0) > 0)
        .map((row) => {
          const ratio = Number(row.ratios?.[person.id]) || 0;
          return {
            label: rowName(row),
            meta: `${formatMoney(row.discountedCents)} × ${plainNumber(ratio)} ÷ ${plainNumber(rowRatioTotal(row))}`,
            value: formatMoney(row.shares?.[person.id] || 0),
            color: person.color,
          };
        });
      const netDisplay = balance > 0 ? `+${formatMoney(balance)}` : formatMoney(balance);
      netTraces.set(person.id, createFormulaTrace({
        id: `net:${person.id}`,
        title: `${person.name} · Net balance breakdown`,
        resultLabel: 'Net balance',
        resultValue: netDisplay,
        expression: [
          formulaTerm('Paid', formatMoney(paidCents), [`paid:${person.id}`]),
          formulaOperator('−'),
          formulaTerm('Share of costs', formatMoney(shareCents), [`grandShare:${person.id}`]),
          formulaOperator('='),
          formulaResult('Net balance', netDisplay),
        ],
        sourceIds: [`paid:${person.id}`, `grandShare:${person.id}`],
        note: Math.abs(rawBalance - balance) > 1e-6
          ? 'Displayed balance is rounded to the nearest cent.'
          : '',
        details: [
          {
            heading: `Paid by ${person.name}`,
            emptyText: `No expenses are paid by ${person.name}.`,
            rows: paidRows,
            totalLabel: 'Total paid',
            totalValue: formatMoney(paidCents),
          },
          {
            heading: `${person.name}'s share of costs`,
            emptyText: `No expenses include ${person.name}.`,
            rows: shareRows,
            totalLabel: 'Share of costs',
            totalValue: formatMoney(shareCents),
          },
        ],
      }));
    }
    grandTraces = {
      charge: grandChargeTrace,
      service: grandServiceTrace,
      total: grandTotalTrace,
      discount: grandDiscountTrace,
      discounted: grandDiscountedTrace,
      shares: grandShareTraces,
      paid: paidTraces,
      net: netTraces,
    };
  }
  const dropKey = `group:${groupId}`;
  const isExpenseGroupTarget = draggedExpense
    && dropTarget?.type === 'group'
    && dropTarget.groupId === groupId;
  const groupDropPosition = draggedGroup
    && dropTarget?.type === 'group'
    && dropTarget.groupId === groupId
    ? dropTarget.position
    : null;
  const groupDropAfterGrandTotal = groupDropPosition === 'after'
    && groupIndex === ledger.groups.length - 1;
  const sectionDropPosition = groupDropAfterGrandTotal ? null : groupDropPosition;
  const rateControls = (
    <>
      {serviceChargeEnabled && (
        <label
          className="group-service-charge-setting"
          data-formula-cell={`groupService:${groupId}`}
        >
          <span>Service charge %</span>
          <span className="editable-text-wrap group-service-charge-wrap">
            <input
              type="number"
              min="0"
              step="0.01"
              aria-label={`Service charge percentage for ${group.name}`}
              value={serviceChargePercentDraft}
              onChange={(event) => setServiceChargePercentDraft(event.target.value)}
              onBlur={() => {
                const saved = updateGroupServiceChargePercent(groupId, serviceChargePercentDraft);
                if (!saved) setServiceChargePercentDraft(String(group.serviceChargePercent ?? 0));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
            <span className="editable-pencil" aria-hidden="true">✎</span>
          </span>
        </label>
      )}
      {discountEnabled && (
        <label
          className="group-discount-setting"
          data-formula-cell={`groupDiscount:${groupId}`}
        >
          <span>Discount factor</span>
          <span className="editable-text-wrap group-discount-factor-wrap">
            <input
              type="number"
              min="0"
              max="1"
              step="0.0001"
              aria-label={`Discount factor for ${group.name}`}
              value={discountFactorDraft}
              onChange={(event) => setDiscountFactorDraft(event.target.value)}
              onBlur={() => {
                const saved = updateGroupDiscountFactor(groupId, discountFactorDraft);
                if (!saved) setDiscountFactorDraft(String(group.discountFactor ?? 1));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
            <span className="editable-pencil" aria-hidden="true">✎</span>
          </span>
        </label>
      )}
    </>
  );
  const insertionRows = expenses.length
    ? expenses.flatMap((expense) => [
      <tr className="row-insertion-row" key={`insert-before-${expense.id}`}>
        <td className="row-insertion-cell" colSpan={columnCount}>
          <button
            className="row-insert-button"
            type="button"
            aria-label={`Add item to ${group.name} before ${expense.name || 'this item'}`}
            title="Add item at this position"
            onClick={() => addExpense(groupId, expense.id)}
          >＋</button>
        </td>
      </tr>,
      <ExpenseRow
        key={expense.id}
        expense={expense}
        group={group}
        row={rows.find((item) => item.id === expense.id)}
        serviceChargeEnabled={serviceChargeEnabled}
        discountEnabled={discountEnabled}
        {...expenseRowProps}
      />,
    ])
    : null;

  return (
    <section
      className={`ledger-section ${draggedGroup === groupId ? 'is-dragging' : ''} ${sectionDropPosition ? `group-drop-${sectionDropPosition}` : ''}`}
      key={dropKey}
      onDragOver={(event) => {
        if (!isGroupDrag(event)) return;
        event.preventDefault();
        const sourceGroupId = getDraggedGroupId(event);
        if (sourceGroupId === groupId) {
          setDropTarget(null);
          return;
        }
        const position = getGroupDropPosition(event);
        setDropTarget((current) => (
          current?.type === 'group'
            && current.groupId === groupId
            && current.position === position
            ? current
            : { type: 'group', groupId, position }
        ));
      }}
      onDrop={(event) => handleGroupDrop(event, groupId)}
    >
      <div
        className={`section-heading group-drop-target ${isExpenseGroupTarget ? 'is-drop-target' : ''}`}
        onDragOver={(event) => {
          if (isGroupDrag(event)) return;
          event.preventDefault();
          if (!draggedExpense && !draggedGroup) return;
          const position = 'after';
          setDropTarget((current) => (
            current?.type === 'group'
              && current.groupId === groupId
              && current.position === position
              ? current
              : { type: 'group', groupId, position }
          ));
        }}
        onDrop={(event) => handleGroupDrop(event, groupId, true)}
      >
        <div>
          <div className="section-title-row">
            <button
              className="group-collapse-toggle"
              type="button"
              aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${group.name} group`}
              aria-expanded={!group.collapsed}
              title={`${group.collapsed ? 'Expand' : 'Collapse'} group`}
              onClick={() => toggleGroup(groupId)}
            >
              <span aria-hidden="true">{group.collapsed ? '▸' : '▾'}</span>
            </button>
            {!isMobile && (
              <button
                className="group-drag-handle"
                type="button"
                draggable
                aria-label={`Drag ${group.name} group to reorder`}
                title="Drag to reorder groups"
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData(groupDragType, groupId);
                  event.dataTransfer.setData('text/plain', groupId);
                  draggedGroupRef.current = groupId;
                  setDraggedGroup(groupId);
                  setDropTarget(null);
                }}
                onDragEnd={clearGroupDrag}
              >
                <span className="drag-grip" aria-hidden="true">⠿</span>
              </button>
            )}
            <span className="editable-text-wrap group-name-text-wrap">
              <input
                className="group-name-input"
                aria-label="Group name"
                maxLength={32}
                value={group.name}
                onChange={(event) => renameGroup(groupId, event.target.value)}
                onBlur={(event) => {
                  if (!event.currentTarget.value.trim()) renameGroup(groupId, 'New group');
                }}
              />
              <span className="editable-pencil" aria-hidden="true">✎</span>
            </span>
            {!isMobile && rateControls}
            <span className="row-count">{expenses.length} items</span>
            {!isMobile && (
              <button
                className="icon-button remove-group"
                type="button"
                aria-label={`Remove ${group.name} group`}
                title="Remove group"
                onClick={() => removeGroup(groupId)}
              >
                ×
              </button>
            )}
            <FormulaTarget className="group-total" trace={groupTotalTrace}>
              {formatMoney(groupTotal)}
            </FormulaTarget>
          </div>
          {isMobile && (
            <>
              <div className="mobile-group-actions">
                <button
                  type="button"
                  aria-label={`Move ${group.name} group up`}
                  disabled={groupIndex === 0}
                  onClick={() => onMoveGroupByOffset?.(groupId, -1)}
                >
                  ↑ Move
                </button>
                <button
                  type="button"
                  aria-label={`Move ${group.name} group down`}
                  disabled={groupIndex === ledger.groups.length - 1}
                  onClick={() => onMoveGroupByOffset?.(groupId, 1)}
                >
                  ↓ Move
                </button>
                <button
                  className="is-danger"
                  type="button"
                  aria-label={`Remove ${group.name} group`}
                  onClick={() => removeGroup(groupId)}
                >
                  Remove
                </button>
              </div>
              {(serviceChargeEnabled || discountEnabled) && (
                <details className="mobile-group-rates">
                  <summary>Rates</summary>
                  <div className="mobile-group-rates-fields">{rateControls}</div>
                </details>
              )}
            </>
          )}
        </div>
      </div>
      {isMobile ? (
        <div className="mobile-group-content">
          {!group.collapsed && (
            <div className="mobile-expense-list">
              {expenses.length ? expenses.map((expense, index) => (
                <MobileExpenseCard
                  key={expense.id}
                  expense={expense}
                  row={rows.find((item) => item.id === expense.id)}
                  group={group}
                  groups={ledger.groups}
                  people={ledger.people}
                  index={index}
                  groupExpenseCount={expenses.length}
                  serviceChargeEnabled={serviceChargeEnabled}
                  discountEnabled={discountEnabled}
                  formatMoney={formatMoney}
                  formatCharge={expenseRowProps.formatCharge}
                  editingAmount={expenseRowProps.editingAmount}
                  setEditingAmount={expenseRowProps.setEditingAmount}
                  finishAmountEdit={expenseRowProps.finishAmountEdit}
                  splitExpenseId={expenseRowProps.splitExpenseId}
                  onToggleSplitEditor={expenseRowProps.onToggleSplitEditor}
                  onSplitEveryoneEqually={expenseRowProps.onSplitEveryoneEqually}
                  updateExpense={expenseRowProps.updateExpense}
                  duplicateExpense={expenseRowProps.duplicateExpense}
                  removeExpense={expenseRowProps.removeExpense}
                  onMoveExpenseUp={moveExpenseUp}
                  onMoveExpenseDown={moveExpenseDown}
                  onMoveExpenseToGroup={moveExpenseToGroup}
                />
              )) : (
                <div className="mobile-empty-group">
                  <button className="empty-add-row" type="button" onClick={() => addExpense(groupId)}>
                    ＋ Add first item
                  </button>
                </div>
              )}
              {expenses.length > 0 && (
                <button
                  className="mobile-add-item-button"
                  type="button"
                  onClick={() => addExpense(groupId)}
                >
                  ＋ Add item
                </button>
              )}
            </div>
          )}
          <MobileGroupSummary
            groupId={groupId}
            groupName={groupName}
            expenseCount={expenses.length}
            groupRows={groupRows}
            groupCharge={groupCharge}
            groupServiceCharge={groupServiceCharge}
            groupSubtotal={groupSubtotal}
            groupDiscount={groupDiscount}
            groupTotal={groupTotal}
            subtotalChargeTrace={subtotalChargeTrace}
            subtotalServiceTrace={subtotalServiceTrace}
            subtotalTotalTrace={subtotalTotalTrace}
            subtotalDiscountTrace={subtotalDiscountTrace}
            subtotalDiscountedTrace={subtotalDiscountedTrace}
            subtotalShareTraces={subtotalShareTraces}
            serviceChargeEnabled={serviceChargeEnabled}
            discountEnabled={discountEnabled}
            people={ledger.people}
            formatMoney={formatMoney}
            showGrand={isLastGroup}
            grandTraces={grandTraces}
            totals={totals}
            settlement={settlement}
            transfers={transfers}
            selectedHubPerson={selectedHubPerson}
            settlementChoice={settlementChoice}
            settlementSelectId={settlementSelectId}
            onChangeSettlementChoice={onChangeSettlementChoice}
          />
        </div>
      ) : (
      <div className="table-scroll" ref={setTableScrollRef}>
        <table className="expense-table" ref={tableRef} style={{ minWidth: `${minWidth}px` }}>
          <ExpenseColumns
            people={ledger.people}
            serviceChargeEnabled={serviceChargeEnabled}
            discountEnabled={discountEnabled}
          />
          <tbody>
            {!group.collapsed && expenses.length ? (
              <>
                {insertionRows}
                <tr className="row-insertion-row" key={`insert-after-${expenses[expenses.length - 1].id}`}>
                  <td className="row-insertion-cell" colSpan={columnCount}>
                    <button
                      className="row-insert-button"
                      type="button"
                      aria-label={`Add item to the end of ${group.name}`}
                      title="Add item at this position"
                      onClick={() => addExpense(groupId)}
                    >＋</button>
                  </td>
                </tr>
              </>
            ) : !group.collapsed ? (
              <tr className="empty-row">
                <td colSpan={columnCount}>
                  <button className="empty-add-row" type="button" onClick={() => addExpense(groupId)}>
                    ＋ Add first item
                  </button>
                </td>
              </tr>
            ) : null}
            <tr className="subtotal-row">
              <td>Subtotal</td>
              <td data-formula-cell={`subtotalCharge:${groupId}`}>
                <FormulaTarget trace={subtotalChargeTrace}>
                  {formatMoney(groupCharge)}
                </FormulaTarget>
              </td>
              {serviceChargeEnabled && (
                <>
                  <td data-formula-cell={`subtotalService:${groupId}`}>
                    <FormulaTarget trace={subtotalServiceTrace}>
                      {groupServiceCharge === 0 ? '—' : formatMoney(groupServiceCharge)}
                    </FormulaTarget>
                  </td>
                  <td data-formula-cell={`subtotalTotal:${groupId}`}>
                    <FormulaTarget trace={subtotalTotalTrace}>
                      {groupSubtotal === 0 ? '—' : formatMoney(groupSubtotal)}
                    </FormulaTarget>
                  </td>
                </>
              )}
              {discountEnabled && (
                <>
                  <td className="discount-total" data-formula-cell={`subtotalDiscount:${groupId}`}>
                    <FormulaTarget trace={subtotalDiscountTrace}>
                      {groupDiscount === 0 ? '—' : formatMoney(groupDiscount)}
                    </FormulaTarget>
                  </td>
                  <td data-formula-cell={`subtotalDiscounted:${groupId}`}>
                    <FormulaTarget trace={subtotalDiscountedTrace}>
                      {groupTotal === 0 ? '—' : formatMoney(groupTotal)}
                    </FormulaTarget>
                  </td>
                </>
              )}
              <td className="payer-cell" />
              {ledger.people.map((person) => {
                const personShare = groupRows.reduce((sum, row) => sum + (row.shares[person.id] || 0), 0);
                return (
                  <td
                    data-formula-cell={`subtotalShare:${groupId}:${person.id}`}
                    key={person.id}
                  >
                    <FormulaTarget trace={subtotalShareTraces.get(person.id)}>
                      {formatMoney(personShare)}
                    </FormulaTarget>
                  </td>
                );
              })}
              <td />
            </tr>
            {groupIndex === ledger.groups.length - 1 && (
              <>
                <tr className={`grand-total-row ${groupDropAfterGrandTotal ? 'group-drop-after-last' : ''}`}>
                  <td>Grand Total</td>
                  <td data-formula-cell="grandCharge">
                    <FormulaTarget trace={grandTraces.charge}>
                      {formatMoney(totals.charge)}
                    </FormulaTarget>
                  </td>
                  {serviceChargeEnabled && (
                    <>
                      <td data-formula-cell="grandService">
                        <FormulaTarget trace={grandTraces.service}>
                          {totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}
                        </FormulaTarget>
                      </td>
                      <td data-formula-cell="grandTotal">
                        <FormulaTarget trace={grandTraces.total}>
                          {totals.total === 0 ? '—' : formatMoney(totals.total)}
                        </FormulaTarget>
                      </td>
                    </>
                  )}
                  {discountEnabled && (
                    <>
                      <td className="discount-total" data-formula-cell="grandDiscount">
                        <FormulaTarget trace={grandTraces.discount}>
                          {totals.discount === 0 ? '—' : formatMoney(totals.discount)}
                        </FormulaTarget>
                      </td>
                      <td data-formula-cell="grandDiscounted">
                        <FormulaTarget trace={grandTraces.discounted}>
                          {totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}
                        </FormulaTarget>
                      </td>
                    </>
                  )}
                  <td className="payer-cell">Share of costs</td>
                  {ledger.people.map((person) => (
                    <td data-formula-cell={`grandShare:${person.id}`} key={person.id}>
                      <FormulaTarget trace={grandTraces.shares.get(person.id)}>
                        {formatMoney(totals.people[person.id]?.share || 0)}
                      </FormulaTarget>
                    </td>
                  ))}
                  <td />
                </tr>
                <tr className="settlement-row">
                  <td>Paid</td>
                  {Array.from({ length: settlementSpacerCount }, (_, index) => <td key={index} />)}
                  {settlement.map(({ person, paid }) => (
                    <td data-formula-cell={`paid:${person.id}`} key={person.id}>
                      <FormulaTarget trace={grandTraces.paid.get(person.id)}>
                        {formatMoney(paid)}
                      </FormulaTarget>
                    </td>
                  ))}
                  <td />
                </tr>
                <tr
                  className={`settlement-row net-balance-row ${hasSettleUpArrows ? 'has-settle-up-arrows' : ''}`}
                  ref={netBalanceRowRef}
                  style={hasSettleUpArrows
                    ? { '--settle-up-row-height': `${settleUpRowHeight}px` }
                    : undefined}
                >
                  <td>
                    Net balance
                    {hasSettleUpArrows && (
                      <>
                        <span className="net-balance-settle-hint">Arrows show transfers</span>
                        <span className="sr-only">
                          Suggested transfers: {transfers.map((transfer) => (
                            `${personName(transfer.fromId)} pays ${personName(transfer.toId)} ${formatMoney(transfer.amountCents)}`
                          )).join('; ')}.
                        </span>
                      </>
                    )}
                  </td>
                  {Array.from(
                    { length: Math.max(0, settlementSpacerCount - 1) },
                    (_, index) => <td key={index} />,
                  )}
                  <td className="payer-cell net-balance-strategy-cell">
                    <label className="settlement-strategy-label" htmlFor={settlementSelectId}>
                      Settle up
                    </label>
                    <span className="settlement-select-control">
                      {selectedHubPerson && <PersonDot color={selectedHubPerson.color} />}
                      <select
                        id={settlementSelectId}
                        className="settlement-select"
                        aria-label="Settlement strategy"
                        title={selectedHubPerson ? `Hub: ${selectedHubPerson.name}` : 'Greedy'}
                        value={settlementChoice}
                        onChange={(event) => onChangeSettlementChoice?.(event.target.value)}
                      >
                        <option value="greedy">Greedy</option>
                        {ledger.people.map((person) => (
                          <option key={person.id} value={`hub:${person.id}`}>
                            Hub: {person.name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </td>
                  {settlement.map(({ person, balance }) => (
                    <td
                      className={balance > 0 ? 'net-balance-positive' : balance < 0 ? 'net-balance-negative' : ''}
                      data-formula-cell={`net:${person.id}`}
                      key={person.id}
                      ref={(element) => {
                        if (element) netBalanceCellsRef.current.set(person.id, element);
                        else netBalanceCellsRef.current.delete(person.id);
                      }}
                    >
                      <FormulaTarget className="net-balance-amount" trace={grandTraces.net.get(person.id)}>
                        {balance > 0 ? '+' : ''}{formatMoney(balance)}
                      </FormulaTarget>
                      <span className="net-balance-description">
                        {balance > 0 ? 'gets back' : balance < 0 ? 'owes' : 'settled'}
                      </span>
                    </td>
                  ))}
                  <td />
                </tr>
              </>
            )}
          </tbody>
        </table>
        {hasSettleUpArrows && arrowOverlay && (
          <svg
            className="settle-up-arrows"
            aria-hidden="true"
            style={{
              top: `${arrowOverlay.top}px`,
              left: `${arrowOverlay.left}px`,
              width: `${arrowOverlay.width}px`,
              height: `${arrowOverlay.height}px`,
            }}
            viewBox={`0 0 ${arrowOverlay.width} ${arrowOverlay.height}`}
          >
            <defs>
              <marker
                id={arrowMarkerId}
                markerWidth="7"
                markerHeight="7"
                refX="6.2"
                refY="3.5"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M 0 0 L 7 3.5 L 0 7 Z" fill="#635bca" />
              </marker>
            </defs>
            {arrowOverlay.arrows.map((arrow) => (
              <g key={arrow.key}>
                <path
                  className="settle-up-arrow-path"
                  d={arrow.path}
                  markerEnd={`url(#${arrowMarkerId})`}
                />
                <rect
                  className="settle-up-arrow-label-bg"
                  x={arrow.labelX - arrow.labelWidth / 2}
                  y={arrow.labelY - 6.5}
                  width={arrow.labelWidth}
                  height="13"
                  rx="4"
                />
                <text
                  className="settle-up-arrow-label"
                  x={arrow.labelX}
                  y={arrow.labelY + 0.5}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {arrow.label}
                </text>
              </g>
            ))}
            {arrowOverlay.peopleBadges.map((badge) => (
              <g key={badge.key} className="settle-up-person-badge">
                <rect
                  x={badge.x - badge.width / 2}
                  y={badge.y - badge.height / 2}
                  width={badge.width}
                  height={badge.height}
                  rx="8"
                />
                <circle
                  cx={badge.x - badge.width / 2 + 9}
                  cy={badge.y}
                  r="2.5"
                  fill={badge.color}
                />
                <text
                  x={badge.x + 3}
                  y={badge.y + 0.5}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {badge.name}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>
      )}
      {isLastGroup && !isMobile && (
        <p className="settle-up-disclaimer">
          Settlement suggestions are estimates. Verify totals and amounts before sending money.
        </p>
      )}
    </section>
  );
}
