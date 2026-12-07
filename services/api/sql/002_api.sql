CREATE TABLE IF NOT EXISTS api_users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'operator')),
    generation text NOT NULL REFERENCES stellar_streams (generation),
    muxed_id numeric(20, 0),
    active boolean NOT NULL DEFAULT true,
    CHECK ((role = 'admin' AND muxed_id IS NULL) OR (role = 'operator' AND muxed_id IS NOT NULL)),
    FOREIGN KEY (generation, muxed_id) REFERENCES points_of_sale (generation, muxed_id)
);

CREATE TABLE IF NOT EXISTS mock_receipts (
    payment_id bigint PRIMARY KEY REFERENCES stellar_payments (id),
    reference text NOT NULL UNIQUE,
    issued_at timestamptz NOT NULL DEFAULT now()
);
