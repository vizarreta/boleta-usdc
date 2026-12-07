#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, Env, MuxedAddress,
};

#[contracttype]
#[derive(Clone)]
enum Key {
    Admin,
    Asset,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TreasuryError {
    InvalidAmount = 1,
    InsufficientBalance = 2,
    InvalidRecipient = 3,
    MissingConfiguration = 4,
}

#[contract]
pub struct Treasury;

#[contractimpl]
impl Treasury {
    pub fn __constructor(env: Env, admin: Address, asset: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Asset, &asset);
        extend_instance_ttl(&env);
    }

    pub fn balance(env: Env) -> Result<i128, TreasuryError> {
        Ok(
            token::StellarAssetClient::new(&env, &configured_address(&env, &Key::Asset)?)
                .balance(&env.current_contract_address()),
        )
    }

    pub fn withdraw(env: Env, recipient: MuxedAddress, amount: i128) -> Result<(), TreasuryError> {
        configured_address(&env, &Key::Admin)?.require_auth();

        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }

        let treasury = env.current_contract_address();
        if recipient.address() == treasury {
            return Err(TreasuryError::InvalidRecipient);
        }

        let asset = configured_address(&env, &Key::Asset)?;
        let token = token::StellarAssetClient::new(&env, &asset);
        token
            .balance(&treasury)
            .checked_sub(amount)
            .filter(|remaining| *remaining >= 0)
            .ok_or(TreasuryError::InsufficientBalance)?;

        token.transfer(&treasury, &recipient, &amount);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn maintain(env: Env) -> Result<(), TreasuryError> {
        configured_address(&env, &Key::Admin)?.require_auth();
        extend_instance_ttl(&env);
        Ok(())
    }
}

fn configured_address(env: &Env, key: &Key) -> Result<Address, TreasuryError> {
    env.storage()
        .instance()
        .get(key)
        .ok_or(TreasuryError::MissingConfiguration)
}

fn extend_instance_ttl(env: &Env) {
    let target = env.storage().max_ttl().min(120_960);
    env.storage().instance().extend_ttl(target / 2, target);
}

#[cfg(test)]
mod test;
