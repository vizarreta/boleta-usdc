CREATE TABLE IF NOT EXISTS stellar_streams (
    generation text PRIMARY KEY,
    sac text NOT NULL,
    treasury text NOT NULL,
    start_ledger bigint NOT NULL CHECK (start_ledger BETWEEN 1 AND 4294967295),
    cursor text
);

CREATE TABLE IF NOT EXISTS points_of_sale (
    generation text NOT NULL REFERENCES stellar_streams (generation),
    muxed_id numeric(20, 0) NOT NULL CHECK (muxed_id BETWEEN 0 AND 18446744073709551615),
    name text NOT NULL CHECK (length(name) > 0),
    PRIMARY KEY (generation, muxed_id)
);

CREATE TABLE IF NOT EXISTS stellar_payments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    generation text NOT NULL REFERENCES stellar_streams (generation),
    event_id text NOT NULL,
    muxed_id numeric(20, 0) NOT NULL CHECK (muxed_id BETWEEN 0 AND 18446744073709551615),
    ledger bigint NOT NULL CHECK (ledger BETWEEN 1 AND 4294967295),
    transaction_hash text NOT NULL,
    payer text NOT NULL,
    amount numeric(39, 0) NOT NULL CHECK (amount BETWEEN 1 AND 170141183460469231731687303715884105727),
    ledger_closed_at timestamptz NOT NULL,
    UNIQUE (generation, event_id)
);

CREATE TABLE IF NOT EXISTS receipt_outbox (
    payment_id bigint PRIMARY KEY REFERENCES stellar_payments (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS payments_by_pos ON stellar_payments (generation, muxed_id);
CREATE INDEX IF NOT EXISTS pending_receipts ON receipt_outbox (created_at, payment_id)
    WHERE processed_at IS NULL;
