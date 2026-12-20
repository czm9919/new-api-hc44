package model

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

// PluginRecord is one frontend domain plugin (@hc63-plugin/<domain>) of the
// plugin registry. The catalog of known domains lives in
// pkg/pluginhub/domains.go; rows here are the persisted half of the plugin
// lifecycle: install state (upserted at startup), enable state and the
// config payload the console edits.
type PluginRecord struct {
	Id          int64    `json:"id"`
	Domain      string   `json:"domain" gorm:"size:64;not null;uniqueIndex"`
	Title       string   `json:"title" gorm:"size:128;not null"`
	TitleZh     string   `json:"title_zh" gorm:"size:128;not null"`
	Description string   `json:"description" gorm:"type:text"`
	Author      string   `json:"author" gorm:"size:64;not null"`
	Version     string   `json:"version" gorm:"size:64;not null"`
	Enabled     bool     `json:"enabled" gorm:"not null"`
	Config      LongText `json:"config"`
	InstalledAt int64    `json:"installed_at" gorm:"not null"`
	UpdatedAt   int64    `json:"updated_at" gorm:"not null"`
}

// UpsertPluginRecords installs missing domains and refreshes the catalog
// metadata of known ones. Enable state and config are user data and survive a
// catalog refresh; a fresh domain starts disabled, which the web console
// renders as the plugin-not-installed placeholder page.
func UpsertPluginRecords(records []PluginRecord) error {
	now := time.Now().Unix()
	return DB.Transaction(func(tx *gorm.DB) error {
		for i := range records {
			record := records[i]
			var existing PluginRecord
			err := tx.Where(&PluginRecord{Domain: record.Domain}).First(&existing).Error
			if err == nil {
				updates := map[string]any{
					"title":       record.Title,
					"title_zh":    record.TitleZh,
					"description": record.Description,
					"author":      record.Author,
					"version":     record.Version,
					"updated_at":  now,
				}
				if err = tx.Model(&existing).Updates(updates).Error; err != nil {
					return err
				}
				continue
			}
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
			record.Enabled = false
			record.Config = ""
			record.InstalledAt = now
			record.UpdatedAt = now
			if err = tx.Create(&record).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func ListPluginRecords() ([]PluginRecord, error) {
	var records []PluginRecord
	err := DB.Order("domain").Find(&records).Error
	return records, err
}

func GetPluginRecord(domain string) (*PluginRecord, error) {
	var record PluginRecord
	if err := DB.Where(&PluginRecord{Domain: domain}).First(&record).Error; err != nil {
		return nil, err
	}
	return &record, nil
}

// IsPluginDomainEnabled reports whether a frontend domain plugin is enabled.
// An unknown domain is disabled.
func IsPluginDomainEnabled(domain string) bool {
	record, err := GetPluginRecord(domain)
	return err == nil && record.Enabled
}

func SetPluginRecordEnabled(domain string, enabled bool) error {
	result := DB.Model(&PluginRecord{}).
		Where(&PluginRecord{Domain: domain}).
		Updates(map[string]any{"enabled": enabled, "updated_at": time.Now().Unix()})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func SetPluginRecordConfig(domain string, config string) error {
	result := DB.Model(&PluginRecord{}).
		Where(&PluginRecord{Domain: domain}).
		Updates(map[string]any{"config": config, "updated_at": time.Now().Unix()})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}
