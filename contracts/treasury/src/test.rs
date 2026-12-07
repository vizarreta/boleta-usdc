use super::*;
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    IntoVal,
};

const UNITS: i128 = 10_000_000;

struct Fixture {
    env: Env,
    admin: Address,
    asset: Address,
    treasury: Address,
    recipient: Address,
}

impl Fixture {
    fn new() -> Self {
        let env = Env::default();
        let admin = Address::generate(&env);
        let issuer = Address::generate(&env);
        let asset = env
            .register_stellar_asset_contract_v2(issuer.clone())
            .address();
        let treasury = env.register(Treasury, (&admin, &asset));
        let recipient = Address::generate(&env);

        token::StellarAssetClient::new(&env, &asset)
            .mock_auths(&[MockAuth {
                address: &issuer,
                invoke: &MockAuthInvoke {
                    contract: &asset,
                    fn_name: "mint",
                    args: (&treasury, UNITS).into_val(&env),
                    sub_invokes: &[],
                },
            }])
            .mint(&treasury, &UNITS);
        env.set_auths(&[]);

        Self {
            env,
            admin,
            asset,
            treasury,
            recipient,
        }
    }

    fn client(&self) -> TreasuryClient<'_> {
        TreasuryClient::new(&self.env, &self.treasury)
    }
}

#[test]
fn pays_recipient_from_the_vault_with_exact_owner_authorization() {
    let fixture = Fixture::new();
    let recipient = MuxedAddress::from(&fixture.recipient);
    let amount = 4_000_000;
    fixture
        .client()
        .mock_auths(&[MockAuth {
            address: &fixture.admin,
            invoke: &MockAuthInvoke {
                contract: &fixture.treasury,
                fn_name: "withdraw",
                args: (&recipient, amount).into_val(&fixture.env),
                sub_invokes: &[],
            },
        }])
        .withdraw(&recipient, &amount);

    let asset = token::StellarAssetClient::new(&fixture.env, &fixture.asset);
    assert_eq!(asset.balance(&fixture.recipient), amount);
    assert_eq!(fixture.client().balance(), UNITS - amount);
}

#[test]
fn rejects_withdraw_and_maintenance_without_owner_authorization() {
    let fixture = Fixture::new();
    let client = fixture.client();
    let recipient = MuxedAddress::from(&fixture.recipient);

    assert!(client.try_withdraw(&recipient, &1).is_err());
    assert!(client.try_maintain().is_err());
    assert_eq!(client.balance(), UNITS);
}

#[test]
fn rejects_invalid_amount_insufficient_funds_and_self_transfer() {
    let fixture = Fixture::new();
    let client = fixture.client();
    let recipient = MuxedAddress::from(&fixture.recipient);
    let treasury = MuxedAddress::from(&fixture.treasury);
    fixture.env.mock_all_auths();

    assert_eq!(
        client.try_withdraw(&recipient, &0),
        Err(Ok(TreasuryError::InvalidAmount))
    );
    assert_eq!(
        client.try_withdraw(&recipient, &i128::MIN),
        Err(Ok(TreasuryError::InvalidAmount))
    );
    assert_eq!(
        client.try_withdraw(&recipient, &(UNITS + 1)),
        Err(Ok(TreasuryError::InsufficientBalance))
    );
    assert_eq!(
        client.try_withdraw(&treasury, &1),
        Err(Ok(TreasuryError::InvalidRecipient))
    );
    assert_eq!(client.balance(), UNITS);
}

#[test]
fn two_cap84_destinations_credit_the_same_treasury() {
    use soroban_sdk::testutils::MuxedAddress as _;

    let fixture = Fixture::new();
    let payer = Address::generate(&fixture.env);
    let asset = token::StellarAssetClient::new(&fixture.env, &fixture.asset);
    fixture.env.mock_all_auths();

    let first = MuxedAddress::new(&fixture.treasury, 1);
    let second = MuxedAddress::new(&fixture.treasury, u64::MAX);
    assert_eq!(first.id(), Some(1));
    assert_eq!(second.id(), Some(u64::MAX));

    // The fixture's balance is already in the treasury. Fund the payer by
    // withdrawing from that existing balance before testing inbound payments.
    fixture.client().withdraw(&MuxedAddress::from(&payer), &4);
    asset.transfer(&payer, &first, &1);
    asset.transfer(&payer, &second, &3);

    assert_eq!(fixture.client().balance(), UNITS);
    assert_eq!(asset.balance(&payer), 0);
}
