//! Browser bindings for `oakentower-combat`. All combat rules stay in that crate.
//! Values cross the boundary as JSON strings.

use oakentower_catalog::TypedItemCatalog;
use oakentower_combat::{
    CombatEngine, Estimate, Fixture, GameQuirk, SimConfig, SourceDamage, simulate_seeds,
};
use oakentower_otfr::{CombatFixture, EventKind, Observed, OutcomeWinner, PrngSnapshot, Side};
use serde_json::{Value, json};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Simulator {
    catalog: TypedItemCatalog,
}

#[wasm_bindgen]
impl Simulator {
    /// Takes a JSON array of item records from the catalog.
    #[wasm_bindgen(constructor)]
    pub fn new(items: &str) -> Result<Simulator, String> {
        let items: Vec<Value> = serde_json::from_str(items).map_err(|e| e.to_string())?;
        let items: Vec<String> = items.iter().map(Value::to_string).collect();
        let catalog = TypedItemCatalog::from_records(items.iter().map(String::as_str))?;
        Ok(Self { catalog })
    }

    /// Runs one fight and returns its vitals, events and damage by item.
    pub fn trace(&self, fixture: &str, seed: u32, without: Vec<String>) -> Result<String, String> {
        let mut initial = self.load(fixture)?.initial;
        initial.prng = PrngSnapshot {
            saved_seed: Observed::Observed(seed),
            ..PrngSnapshot::default()
        };
        let engine = CombatEngine::from_initial(&initial, Some(&self.catalog), config(&without)?)
            .map_err(|e| e.to_string())?;
        let (result, summary) = engine.run_with_summary();

        let mut vitals: Vec<(u32, [f64; 4])> = vec![(
            0,
            [
                initial.player.hp,
                initial.player.shield,
                initial.opponent.hp,
                initial.opponent.shield,
            ],
        )];
        for event in &result.events {
            let after = event.after;
            let last = vitals[vitals.len() - 1].1;
            let now = [
                after.player_hp.unwrap_or(last[0]),
                after.player_shield.unwrap_or(last[1]),
                after.opponent_hp.unwrap_or(last[2]),
                after.opponent_shield.unwrap_or(last[3]),
            ];
            if now == last {
                continue;
            }
            match vitals.last_mut() {
                Some(entry) if entry.0 == event.tick => entry.1 = now,
                _ => vitals.push((event.tick, now)),
            }
        }
        let events: Vec<Value> = result
            .events
            .iter()
            .filter_map(|event| {
                describe(&event.kind).map(|mut value| {
                    value["tick"] = json!(event.tick);
                    value["side"] = json!(side(event.side));
                    value
                })
            })
            .collect();
        let damage = |list: &[SourceDamage]| -> Vec<Value> {
            list.iter()
                .map(|d| {
                    json!({
                        "id": d.instance_id, "slug": d.slug, "direct": d.direct, "bleed": d.bleed,
                        "burn": d.burn, "poison": d.poison, "shock": d.shock, "total": d.total(),
                    })
                })
                .collect()
        };
        Ok(json!({
            "seed": seed,
            "winner": winner(result.outcome.winner),
            "ticks": result.outcome.final_tick.unwrap_or(0),
            "ticksPerSecond": initial.room_speed,
            "vitals": vitals,
            "events": events,
            "damage": {
                "player": damage(&summary.player.damage_by_source),
                "opponent": damage(&summary.opponent.damage_by_source),
            },
        })
        .to_string())
    }

    /// Runs `fights` consecutive seeds. Returns every outcome and the summary of the batch.
    pub fn batch(
        &self,
        fixture: &str,
        start: u32,
        fights: u32,
        without: Vec<String>,
    ) -> Result<String, String> {
        let initial = self.load(fixture)?.initial;
        let config = config(&without)?;
        let mut samples = Vec::with_capacity(fights as usize);
        let mut wins = [0.0; 2];
        for offset in 0..fights {
            let one = simulate_seeds(
                &initial,
                Some(&self.catalog),
                config,
                start.wrapping_add(offset),
                1,
            )
            .map_err(|e| e.to_string())?;
            wins[0] += one.player_win_rate.mean;
            wins[1] += one.opponent_win_rate.mean;
            samples.push([one.player_hp.mean, one.opponent_hp.mean, one.seconds.mean]);
        }
        let estimate = |index: usize| {
            let values: Vec<f64> = samples.iter().map(|sample| sample[index]).collect();
            let e = Estimate::of(&values);
            json!({ "mean": e.mean, "stdDev": e.std_dev })
        };
        let share = |wins: f64| wins / f64::from(fights.max(1));
        Ok(json!({
            "start": start,
            "fights": fights,
            "samples": samples,
            "playerWinRate": share(wins[0]),
            "opponentWinRate": share(wins[1]),
            "playerHp": estimate(0),
            "opponentHp": estimate(1),
            "seconds": estimate(2),
        })
        .to_string())
    }

    fn load(&self, fixture: &str) -> Result<CombatFixture, String> {
        Fixture::from_json_str(fixture)?.to_otfr_fixture_with_catalog(&self.catalog)
    }
}

/// Lists the game quirks the simulator reproduces.
#[wasm_bindgen]
pub fn quirks() -> String {
    let list: Vec<Value> = GameQuirk::ALL
        .iter()
        .map(|quirk| {
            let info = quirk.info();
            json!({
                "slug": info.slug, "current": info.current, "intended": info.intended,
                "confirmedIn": info.confirmed_in,
            })
        })
        .collect();
    Value::from(list).to_string()
}

fn config(without: &[String]) -> Result<SimConfig, String> {
    let mut config = SimConfig::default();
    for slug in without {
        let quirk = GameQuirk::from_slug(slug).ok_or_else(|| format!("unknown quirk '{slug}'"))?;
        config.quirks = config.quirks.without(quirk);
    }
    Ok(config)
}

fn side(side: Side) -> &'static str {
    match side {
        Side::Player => "player",
        Side::Opponent => "opponent",
        Side::Both => "both",
        Side::Environment => "environment",
    }
}

fn winner(winner: Observed<OutcomeWinner>) -> Option<&'static str> {
    match winner {
        Observed::Observed(OutcomeWinner::Player) => Some("player"),
        Observed::Observed(OutcomeWinner::Opponent) => Some("opponent"),
        Observed::Observed(OutcomeWinner::Draw) => Some("draw"),
        Observed::Unavailable => None,
    }
}

fn known<T: Clone>(value: &Observed<T>) -> Option<T> {
    match value {
        Observed::Observed(value) => Some(value.clone()),
        Observed::Unavailable => None,
    }
}

/// Keeps the events the interface shows. Projectile launches and random state are left out.
fn describe(kind: &EventKind) -> Option<Value> {
    Some(match kind {
        EventKind::Trigger {
            source_instance_id, ..
        } => {
            json!({ "kind": "trigger", "source": known(source_instance_id) })
        }
        EventKind::ProjectileImpact {
            source_instance_id,
            target_side,
            damage,
            is_crit,
            ..
        } => {
            json!({ "kind": "hit", "source": known(source_instance_id), "target": side(*target_side),
                "amount": known(damage), "crit": known(is_crit) })
        }
        EventKind::DirectDamage {
            source_instance_id,
            target_side,
            amount,
            is_crit,
            ..
        } => {
            json!({ "kind": "hit", "source": known(source_instance_id), "target": side(*target_side),
                "amount": known(amount), "crit": known(is_crit) })
        }
        EventKind::StatusApply {
            source_instance_id,
            target_side,
            status,
            stacks,
        } => {
            json!({ "kind": "apply", "source": known(source_instance_id),
                "target": side(*target_side), "status": status, "amount": known(stacks) })
        }
        EventKind::StatusTick {
            target_side,
            status,
            amount,
            ..
        } => {
            json!({ "kind": "tick", "target": side(*target_side), "status": status,
                "amount": known(amount) })
        }
        EventKind::Heal {
            source_instance_id,
            target_side,
            amount,
        } => {
            json!({ "kind": "heal", "source": known(source_instance_id),
                "target": side(*target_side), "amount": known(amount) })
        }
        EventKind::ShieldGain {
            source_instance_id,
            target_side,
            amount,
        } => {
            json!({ "kind": "shield", "source": known(source_instance_id),
                "target": side(*target_side), "amount": known(amount) })
        }
        EventKind::SuddenDeathTick {
            target_side,
            damage,
            ..
        } => {
            json!({ "kind": "sudden-death", "target": side(*target_side), "amount": known(damage) })
        }
        EventKind::Death { target_side } => {
            json!({ "kind": "death", "target": side(*target_side) })
        }
        _ => return None,
    })
}
