import type { CurrencyCode, FinanceTransaction } from '../types';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calcPriceMargin(params: {
  cost: number;
  marginPercent?: number;
  markupPercent?: number;
  taxPercent?: number;
  units?: number;
}) {
  const cost = Math.max(0, params.cost);
  const taxPercent = Math.min(100, Math.max(0, params.taxPercent ?? 0));
  const units = Math.max(1, Math.round(params.units ?? 1));

  if (cost <= 0) return { error: 'El costo unitario debe ser mayor que 0.' };

  let priceBeforeTax = cost;
  let marginPercent = 30;
  let markupPercent = 0;

  if (params.marginPercent !== undefined) {
    marginPercent = params.marginPercent;
    if (marginPercent < 0 || marginPercent >= 100) {
      return { error: 'El margen bruto debe estar entre 0% y 99.99%.' };
    }
    priceBeforeTax = cost / (1 - marginPercent / 100);
    markupPercent = ((priceBeforeTax - cost) / cost) * 100;
  } else if (params.markupPercent !== undefined) {
    markupPercent = Math.max(0, params.markupPercent);
    priceBeforeTax = cost * (1 + markupPercent / 100);
    marginPercent = priceBeforeTax > 0 ? ((priceBeforeTax - cost) / priceBeforeTax) * 100 : 0;
  } else {
    priceBeforeTax = cost / 0.7;
    markupPercent = ((priceBeforeTax - cost) / cost) * 100;
  }

  const taxAmount = priceBeforeTax * (taxPercent / 100);
  const finalPrice = priceBeforeTax + taxAmount;
  const unitProfit = priceBeforeTax - cost;

  return {
    cost: round2(cost),
    priceBeforeTax: round2(priceBeforeTax),
    taxPercent: round2(taxPercent),
    taxAmount: round2(taxAmount),
    finalPrice: round2(finalPrice),
    unitProfit: round2(unitProfit),
    marginPercent: round2(marginPercent),
    markupPercent: round2(markupPercent),
    units,
    totalCost: round2(cost * units),
    totalRevenue: round2(finalPrice * units),
    totalProfit: round2(unitProfit * units),
  };
}

export function calcBreakEven(fixedCosts: number, sellingPrice: number, variableCost: number) {
  const contribution = sellingPrice - variableCost;
  if (fixedCosts < 0) return { error: 'Los costos fijos no pueden ser negativos.' };
  if (contribution <= 0) return { error: 'El precio de venta debe superar el costo variable.' };
  const units = Math.ceil(fixedCosts / contribution);
  return {
    contributionMargin: round2(contribution),
    contributionPercent: round2((contribution / sellingPrice) * 100),
    exactUnits: round2(fixedCosts / contribution),
    units,
    revenue: round2(units * sellingPrice),
  };
}

export function calcLoan(principal: number, annualRatePercent: number, months: number) {
  const n = Math.min(600, Math.max(1, Math.round(months)));
  if (principal <= 0) return { error: 'El monto del préstamo debe ser mayor que 0.' };
  if (annualRatePercent < 0) return { error: 'La tasa no puede ser negativa.' };
  const r = annualRatePercent / 100 / 12;
  const monthlyPayment =
    r === 0 ? principal / n : (principal * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
  const totalPaid = monthlyPayment * n;
  const totalInterest = totalPaid - principal;
  return {
    monthlyPayment: round2(monthlyPayment),
    totalPaid: round2(totalPaid),
    totalInterest: round2(totalInterest),
    months: n,
  };
}

export function calcCompoundInterest(
  principal: number,
  monthlyContribution: number,
  annualRatePercent: number,
  months: number
) {
  const n = Math.min(600, Math.max(1, Math.round(months)));
  const r = annualRatePercent / 100 / 12;
  let balance = Math.max(0, principal);
  const series: Array<{ month: number; balance: number; contributed: number }> = [];
  for (let m = 1; m <= n; m++) {
    balance = balance * (1 + r) + Math.max(0, monthlyContribution);
    if (n <= 24 || m % Math.ceil(n / 12) === 0 || m === n) {
      series.push({
        month: m,
        balance: round2(balance),
        contributed: round2(Math.max(0, principal) + Math.max(0, monthlyContribution) * m),
      });
    }
  }
  const totalContributed = Math.max(0, principal) + Math.max(0, monthlyContribution) * n;
  return {
    finalBalance: round2(balance),
    totalContributed: round2(totalContributed),
    interestEarned: round2(balance - totalContributed),
    months: n,
    series,
  };
}

export function calcRoi(investment: number, revenue: number, monthlyProfit = 0) {
  if (investment <= 0) return { error: 'La inversión debe ser mayor que 0.' };
  const netProfit = revenue - investment;
  const roiPercent = (netProfit / investment) * 100;
  const paybackMonths = monthlyProfit > 0 ? round2(investment / monthlyProfit) : null;
  return {
    netProfit: round2(netProfit),
    roiPercent: round2(roiPercent),
    paybackMonths,
  };
}

export function calcDiscount(originalPrice: number, discountPercent: number, taxPercent = 0) {
  if (originalPrice < 0) return { error: 'El precio no puede ser negativo.' };
  if (discountPercent < 0 || discountPercent > 100) {
    return { error: 'El descuento debe estar entre 0% y 100%.' };
  }
  const tax = Math.min(100, Math.max(0, taxPercent));
  const savings = originalPrice * (discountPercent / 100);
  const subtotal = originalPrice - savings;
  const taxAmount = subtotal * (tax / 100);
  return {
    savings: round2(savings),
    subtotal: round2(subtotal),
    taxAmount: round2(taxAmount),
    finalPrice: round2(subtotal + taxAmount),
  };
}

export function calcIva(amount: number, taxPercent = 19, included = false) {
  const pct = Math.min(100, Math.max(0, taxPercent));
  if (amount < 0) return { error: 'El monto no puede ser negativo.' };
  if (included) {
    const base = amount / (1 + pct / 100);
    return {
      base: round2(base),
      taxAmount: round2(amount - base),
      total: round2(amount),
    };
  }
  const taxAmount = amount * (pct / 100);
  return {
    base: round2(amount),
    taxAmount: round2(taxAmount),
    total: round2(amount + taxAmount),
  };
}

export function convertCurrencyApprox(amount: number, from: CurrencyCode, to: CurrencyCode): number {
  const toUsd: Record<CurrencyCode, number> = {
    USD: 1,
    COP: 1 / 4150,
    EUR: 1.08,
    MXN: 1 / 20.1,
  };
  return round2((amount * toUsd[from]) / toUsd[to]);
}

export function summarizeCashFlow(
  transactions: FinanceTransaction[],
  targetCurrency: CurrencyCode
) {
  let income = 0;
  let expenses = 0;
  const byCategory: Record<string, number> = {};
  const byMonthMap = new Map<string, { month: string; ingresos: number; gastos: number }>();

  for (const tx of transactions) {
    const val = tx.currency === targetCurrency ? tx.amount : convertCurrencyApprox(tx.amount, tx.currency, targetCurrency);
    const monthKey = tx.date.slice(0, 7) || 'Sin fecha';
    const bucket = byMonthMap.get(monthKey) ?? { month: monthKey, ingresos: 0, gastos: 0 };

    if (tx.type === 'ingreso') {
      income += val;
      bucket.ingresos = round2(bucket.ingresos + val);
    } else {
      expenses += val;
      bucket.gastos = round2(bucket.gastos + val);
      byCategory[tx.category] = round2((byCategory[tx.category] ?? 0) + val);
    }
    byMonthMap.set(monthKey, bucket);
  }

  return {
    income: round2(income),
    expenses: round2(expenses),
    net: round2(income - expenses),
    byCategory,
    monthly: Array.from(byMonthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export function simulateScenario(params: {
  baseIncome: number;
  baseExpenses: number;
  salesDeltaPct: number;
  expenseDeltaPct: number;
  priceDeltaPct: number;
}) {
  const salesFactor = 1 + params.salesDeltaPct / 100;
  const priceFactor = 1 + params.priceDeltaPct / 100;
  const expFactor = 1 + params.expenseDeltaPct / 100;

  const projectedIncome = Math.max(0, params.baseIncome * salesFactor * priceFactor);
  const projectedExpenses = Math.max(0, params.baseExpenses * expFactor);
  const baseNet = params.baseIncome - params.baseExpenses;
  const projectedNet = projectedIncome - projectedExpenses;

  return {
    projectedIncome: round2(projectedIncome),
    projectedExpenses: round2(projectedExpenses),
    projectedNet: round2(projectedNet),
    deltaNet: round2(projectedNet - baseNet),
  };
}
