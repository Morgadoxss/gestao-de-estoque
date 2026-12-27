import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCsvDocument,
  checkInvoiceEnterConflict,
  checkOrderReceiveConflict,
  parseExpectedAt,
  sanitizeCsvCell,
} from '../dist-server/shared/inventoryRules.js'

test('bloqueia entrada dupla quando pedido já foi recebido antes da NF', () => {
  const orders = [{ id: 'pc-1', number: 1001, status: 'recebido' }]
  const invoice = { id: 'nf-1', number: '500', orderId: 'pc-1', status: 'aguardando_entrada' }
  const err = checkInvoiceEnterConflict(invoice, orders)
  assert.match(err, /entrada duplicada bloqueada/)

  const pendingOrders = [{ id: 'pc-1', number: 1001, status: 'aguardando_entrega' }]
  assert.equal(checkInvoiceEnterConflict(invoice, pendingOrders), null)
})

test('bloqueia recebimento manual de pedido quando NF vinculada já lançou entrada', () => {
  const order = { id: 'pc-1', number: 1001, status: 'aguardando_entrega' }
  const invoices = [{ id: 'nf-1', number: '500', orderId: 'pc-1', status: 'entrada_lancada' }]
  const err = checkOrderReceiveConflict(order, invoices)
  assert.match(err, /Já existe nota fiscal lançada/)
})

test('parseExpectedAt rejeita data inválida e aceita data válida ou vazia', () => {
  assert.equal(parseExpectedAt('data-invalida', 5).ok, false)
  assert.equal(parseExpectedAt('2027-01-15', 5).ok, true)
  assert.equal(parseExpectedAt('', 5).ok, true)
})

test('CSV neutraliza fórmulas e inclui BOM UTF-8', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)")
  assert.equal(sanitizeCsvCell('+cmd'), "'+cmd")
  assert.equal(sanitizeCsvCell('-10'), "'-10")
  assert.equal(sanitizeCsvCell('@alert'), "'@alert")
  const csv = buildCsvDocument(['Item', 'Descrição'], [['Copo', '=1+1']])
  assert.ok(csv.startsWith('\ufeff'))
  assert.match(csv, /'=1\+1/)
})
